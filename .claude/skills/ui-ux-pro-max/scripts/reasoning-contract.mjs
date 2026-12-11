#!/usr/bin/env node
// Closed, non-executable grammar for design-system decision rules.

import {
  PyJSONDecodeError, PyValueError, pyCasefold, pyJsonLoads, pyRe, pyReEscape, pySplit, pyStr, pyStrip, pyTruthy,
} from './py-compat.mjs';

export const CONDITION_SIGNALS = {
  if_booking: ['booking', 'appointment', 'calendar'],
  if_boutique: ['boutique'],
  if_casual: ['casual', 'playful'],
  if_checkout: ['checkout', 'payment', 'purchase'],
  if_children: ['child', 'children', 'kids'],
  if_collaboration: ['collaboration', 'multiplayer', 'co-edit'],
  if_competitive: ['competitive', 'leaderboard'],
  if_content_focused: ['content', 'article', 'reading', 'documentation'],
  if_conversion_focused: ['conversion', 'sales', 'signup', 'purchase'],
  if_creative_field: ['creative', 'artist', 'portfolio'],
  if_crop_focused: ['crop', 'farm', 'agriculture'],
  if_dashboard: ['dashboard', 'operations', 'monitoring'],
  if_data_heavy: ['data heavy', 'data-heavy', 'analytics', 'large dataset'],
  if_delivery: ['delivery', 'courier', 'shipping'],
  if_discovery_focused: ['discover', 'discovery', 'browse', 'directory'],
  if_engagement_metric: ['engagement', 'retention', 'contribution'],
  if_experience_focused: ['experience', 'immersive', 'journey'],
  if_gamification: ['gamification', 'badges', 'streak'],
  if_health: ['health', 'medical', 'patient'],
  if_hero_needed: ['hero', 'showcase', 'launch'],
  if_large_dataset: ['large dataset', 'thousands', 'millions'],
  if_light_mode_needed: ['light mode', 'light theme'],
  if_low_performance: ['low performance', 'low-end', 'slow device'],
  if_luxury: ['luxury', 'premium', 'high-end'],
  if_medication: ['medication', 'medicine', 'prescription'],
  if_meditation: ['meditation', 'breathing', 'mindfulness'],
  if_minimal_portfolio: ['minimal portfolio', 'simple portfolio'],
  if_mobile: ['mobile', 'phone', 'tablet', 'ios', 'android'],
  if_personalized: ['personalized', 'personalised', 'recommendation'],
  if_pre_launch: ['pre-launch', 'prelaunch', 'coming soon', 'waitlist'],
  if_salary_focused: ['salary', 'compensation', 'pay range'],
  if_team_collaboration: ['team collaboration', 'team workspace'],
  if_trust_needed: ['trust', 'secure', 'verified', 'authority'],
  if_ux_focused: ['ux', 'usability', 'accessibility', 'accessible'],
  if_video_ready: ['video ready', 'product video', 'demo video'],
};

export const ALLOWED_CONDITIONS = new Set(['must_have', ...Object.keys(CONDITION_SIGNALS)]);
export const ACTION_PREFIXES = new Set(['constraint', 'style', 'pattern', 'mode']);
export const TOKEN_ACTION_PREFIXES = new Set(['constraint', 'style']);
export const TOKEN_RE = pyRe('^[a-z0-9]+(?:-[a-z0-9]+)*$');
export const CONDITION_PATTERNS = Object.fromEntries(
  Object.entries(CONDITION_SIGNALS).map(([condition, signals]) => [
    condition,
    signals.map((signal) => pyRe('(?<!\\w)' + pyReEscape(signal) + '(?!\\w)')),
  ]),
);

// object_pairs_hook that rejects a key seen twice in one JSON object.
function _object_without_duplicates(pairs) {
  const result = {};
  for (const [key, value] of pairs) {
    if (Object.prototype.hasOwnProperty.call(result, key)) {
      throw new PyValueError(`duplicate decision-rule key: ${key}`);
    }
    result[key] = value;
  }
  return result;
}

// True for a JSON object (a Python dict), not an array or null.
const isDict = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// Parse the canonical condition -> action-array representation.
export function parse_decision_rules(raw) {
  let rules;
  try {
    rules = pyJsonLoads(pyTruthy(raw) ? raw : '{}', { objectPairsHook: _object_without_duplicates });
  } catch (error) {
    if (error instanceof PyJSONDecodeError) throw new PyValueError(`invalid decision-rule JSON: ${error.message}`);
    throw error;
  }
  if (!isDict(rules)) {
    throw new PyValueError('decision rules must be a JSON object');
  }
  for (const [condition, actions] of Object.entries(rules)) {
    if (!ALLOWED_CONDITIONS.has(condition)) {
      throw new PyValueError(`unknown decision-rule condition: ${condition}`);
    }
    if (!Array.isArray(actions) || actions.length === 0) {
      throw new PyValueError(`${condition} must map to a non-empty action array`);
    }
    for (const action of actions) {
      _validate_action(action);
    }
    if (actions.length !== new Set(actions).size) {
      throw new PyValueError(`${condition} contains duplicate actions`);
    }
  }
  return rules;
}

// Check one action string against the closed grammar.
function _validate_action(action) {
  if (typeof action !== 'string' || !action.includes(':')) {
    throw new PyValueError(`action must use a known prefix: ${pyStr(action)}`);
  }
  const [prefix, value] = pySplit(action, ':', 1);
  if (!ACTION_PREFIXES.has(prefix)) {
    throw new PyValueError(`unknown decision-rule action: ${action}`);
  }
  if (TOKEN_ACTION_PREFIXES.has(prefix) && !TOKEN_RE.fullmatch(value)) {
    throw new PyValueError(`invalid ${prefix} action value: ${value}`);
  }
  if (prefix === 'pattern' && !pyStrip(value)) {
    throw new PyValueError('pattern action must name a pattern');
  }
  if (prefix === 'mode' && !new Set(['dark', 'light']).has(value)) {
    throw new PyValueError('mode action must be dark or light');
  }
}

// Return deterministic mutations and an audit trail; never execute data.
export function apply_decision_rules(rules, query) {
  const normalized = pyCasefold(pyStr(pyTruthy(query) ? query : ''));
  const result = {
    activated: [], style_ids: [], constraints: [], pattern: null, mode: null,
  };
  for (const [condition, actions] of Object.entries(rules)) {
    const active = condition === 'must_have' || (CONDITION_PATTERNS[condition] ?? []).some(
      (pattern) => pattern.search(normalized) !== null,
    );
    if (!active) {
      continue;
    }
    result.activated.push({ condition, actions: [...actions] });
    for (const action of actions) {
      const [prefix, value] = pySplit(action, ':', 1);
      if (prefix === 'style' && !result.style_ids.includes(value)) {
        result.style_ids.push(value);
      } else if (prefix === 'constraint' && !result.constraints.includes(value)) {
        result.constraints.push(value);
      } else if (prefix === 'pattern') {
        result.pattern = value;
      } else if (prefix === 'mode') {
        result.mode = value;
      }
    }
  }
  return result;
}
