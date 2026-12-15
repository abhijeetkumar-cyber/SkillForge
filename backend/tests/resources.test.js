/**
 * Phase 5: the shared resource library (/api/resources) and the department delete rule.
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { Resource, AuditLog } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, makeDepartment, makeUser, loginAs } = require('./helpers/factories');

let app;
let org;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  app = createApp();
  org = await makeOrg();
});
afterAll(stopTestDb);

const id = (doc) => String(doc._id);
const link = (overrides = {}) => ({
  title: 'MDN: Learn web development',
  url: 'https://developer.mozilla.org/en-US/docs/Learn/',
  resourceType: 'documentation',
  topicId: 'software-engineering',
  departmentIds: [],
  description: 'The basics of HTML, CSS and JavaScript.',
  ...overrides,
});
const titlesFor = async (user) => (await (await loginAs(app, user)).get('/api/resources').expect(200)).body.items.map((item) => item.title);

describe('adding links', () => {
  test('any role adds an https link; the answer has the mock shape', async () => {
    const agent = await loginAs(app, org.trainee);
    const { body } = await agent.post('/api/resources').send(link({ departmentIds: [id(org.department)] })).expect(201);
    expect(body).toEqual({
      id: expect.any(String),
      title: 'MDN: Learn web development',
      description: 'The basics of HTML, CSS and JavaScript.',
      resourceType: 'documentation',
      source: 'link',
      url: 'https://developer.mozilla.org/en-US/docs/Learn/',
      provider: 'MDN Web Docs',
      topicId: 'software-engineering',
      departmentIds: [id(org.department)],
      fileName: null,
      mimeType: null,
      fileSize: null,
      status: 'published',
      version: 1,
      uploadedAt: expect.any(String),
      departments: [{ id: id(org.department), name: 'Engineering' }],
      uploadedBy: { id: id(org.trainee), name: 'Rahul Mehta' },
      permissions: { canRemove: true },
    });
    expect(await AuditLog.countDocuments({ action: 'resource.create' })).toBe(1);
  });

  test('the same page twice is refused, whatever the spelling (409 RESOURCE_LINK_EXISTS)', async () => {
    const agent = await loginAs(app, org.trainer);
    await agent.post('/api/resources').send(link()).expect(201);
    const { body } = await agent.post('/api/resources').send(link({ title: 'MDN again', url: 'https://WWW.developer.mozilla.org/en-US/docs/Learn#top' })).expect(409);
    expect(body.error).toEqual({ code: 'RESOURCE_LINK_EXISTS', field: 'url', message: 'This link is already in the library as "MDN: Learn web development".' });
  });

  test('the form rules (422 with the field)', async () => {
    const agent = await loginAs(app, org.trainer);
    const problem = async (values, field, message) => {
      expect((await agent.post('/api/resources').send(values).expect(422)).body.error).toEqual({ code: 'VALIDATION_ERROR', field, message });
    };
    await problem(link({ title: 'ab' }), 'title', 'Use at least 3 characters.');
    await problem(link({ url: 'http://example.com/page' }), 'url', 'Enter a full link that starts with https://');
    await problem(link({ url: 'https://localhost/page' }), 'url', 'Enter a full link that starts with https://');
    await problem(link({ url: 'javascript:alert(1)' }), 'url', 'Enter a full link that starts with https://');
    await problem(link({ resourceType: 'video' }), 'resourceType', 'Choose a type.'); // uploads are not built
    await problem(link({ topicId: 'cooking' }), 'topicId', 'Choose a topic.');
    await problem(link({ departmentIds: ['nope'] }), 'departmentIds.0', 'Choose departments from the list.');
    await problem(link({ departmentIds: ['64b7f0c2a1b2c3d4e5f60718'] }), 'departmentIds', 'Choose departments from the list.');
    await problem({ ...link(), status: 'draft' }, 'status', 'Unknown field: status.');
    // One checkbox value instead of a list is fine.
    await agent.post('/api/resources').send(link({ departmentIds: id(org.department) })).expect(201);
    await request(app).get('/api/resources').expect(401);
  });
});

describe('who sees and removes what', () => {
  test('company-wide links for all; department links for that department, the team of a manager, the adder and admins', async () => {
    const sales = await makeDepartment('Sales');
    const salesPerson = await makeUser({ role: 'employee', departmentId: sales._id, managerId: org.manager._id, name: 'Sales Trainee' });
    const adder = await loginAs(app, org.otherTrainer);
    await adder.post('/api/resources').send(link({ title: 'For everyone', url: 'https://example.com/everyone' })).expect(201);
    await adder.post('/api/resources').send(link({ title: 'For sales', url: 'https://example.com/sales', departmentIds: [id(sales)] })).expect(201);
    // A draft resource (no form makes one yet; the library keeps the rule).
    await Resource.create({ title: 'Draft notes', resourceType: 'article', url: 'https://example.com/draft', urlKey: 'example.com/draft', topicId: 'sales', status: 'draft', uploadedById: org.otherTrainer._id });

    expect(await titlesFor(org.trainee)).toEqual(['For everyone']); // Engineering
    expect(await titlesFor(salesPerson)).toEqual(['For sales', 'For everyone']);
    expect(await titlesFor(org.manager)).toEqual(['For sales', 'For everyone']); // a team member is in Sales
    expect(await titlesFor(org.otherManager)).toEqual(['For everyone']);
    expect(await titlesFor(org.otherTrainer)).toEqual(['Draft notes', 'For sales', 'For everyone']); // the adder
    expect(await titlesFor(org.admin)).toEqual(['Draft notes', 'For sales', 'For everyone']);
  });

  test('the adder or an admin removes (204); others get 403, and 404 when they cannot see it', async () => {
    const sales = await makeDepartment('Sales');
    const adder = await loginAs(app, org.trainer);
    const { body: open } = await adder.post('/api/resources').send(link({ url: 'https://example.com/a' })).expect(201);
    const { body: hidden } = await adder.post('/api/resources').send(link({ title: 'Sales only', url: 'https://example.com/b', departmentIds: [id(sales)] })).expect(201);

    const trainee = await loginAs(app, org.trainee);
    expect((await trainee.delete(`/api/resources/${open.id}`).expect(403)).body.error.message).toBe('Only the person who added this resource, or an admin, can remove it.');
    expect((await trainee.delete(`/api/resources/${hidden.id}`).expect(404)).body.error.code).toBe('RESOURCE_NOT_FOUND');
    const { body: list } = await trainee.get('/api/resources').expect(200);
    expect(list.items[0].permissions).toEqual({ canRemove: false });

    await adder.delete(`/api/resources/${open.id}`).expect(204);
    await (await loginAs(app, org.admin)).delete(`/api/resources/${hidden.id}`).expect(204);
    expect(await Resource.countDocuments()).toBe(0);
    await adder.delete(`/api/resources/${open.id}`).expect(404);
  });

  test('a department with library resources cannot be deleted (the mock rule)', async () => {
    const admin = await loginAs(app, org.admin);
    const { body: department } = await admin.post('/api/admin/departments').send({ name: 'Legal' }).expect(201);
    const { body: resource } = await admin.post('/api/resources').send(link({ departmentIds: [department.id] })).expect(201);
    expect((await admin.delete(`/api/admin/departments/${department.id}`).expect(409)).body.error).toEqual({
      code: 'DEPARTMENT_IN_USE',
      field: null,
      message: 'Legal is used by 1 resource. Move them first.',
    });
    await admin.delete(`/api/resources/${resource.id}`).expect(204);
    await admin.delete(`/api/admin/departments/${department.id}`).expect(200);
  });
});
