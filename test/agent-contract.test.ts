import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import * as index from '../src/index';

const root = path.resolve(__dirname, '..');
const manifest = parse(fs.readFileSync(path.join(root, 'manifest.yml'), 'utf8'));
const prompt = fs.readFileSync(path.join(root, 'prompts/agent.md'), 'utf8');

describe('Rovo agent contract', () => {
  const agent = manifest.modules['rovo:agent'][0];
  const actions: { key: string; function: string; actionVerb: string; description: string }[] = manifest.modules.action;
  const fns = new Map((manifest.modules.function as { key: string; handler: string }[]).map((f) => [f.key, f.handler]));

  it('every agent action exists, is described in the prompt and has an exported handler', () => {
    for (const key of agent.actions) {
      const a = actions.find((x) => x.key === key);
      expect(a, key).toBeDefined();
      expect(prompt).toContain(`\`${key}\``);
      const handler = fns.get(a!.function)!.replace(/^index\./, '');
      expect(typeof (index as Record<string, unknown>)[handler], handler).toBe('function');
    }
  });

  it('writes are two-step CREATE actions with a confirm input; reads are GET', () => {
    for (const a of actions) {
      const inputs = (a as unknown as { inputs: Record<string, unknown> }).inputs ?? {};
      if (a.actionVerb === 'CREATE') expect(Object.keys(inputs)).toContain('confirm');
      else expect(a.actionVerb).toBe('GET');
    }
    expect(manifest.modules['rovo:mcp'][0].tools.every((t: string) => actions.find((a) => a.key === t)?.actionVerb === 'GET')).toBe(true);
  });

  it('the prompt carries the grounding, disclosure and consent rules', () => {
    expect(prompt).toMatch(/Receipts or nothing/);
    expect(prompt).toMatch(/dataSource: "sample"/);
    expect(prompt).toMatch(/confirm=true/);
    expect(prompt).toMatch(/never rank/i);
    expect(agent.conversationStarters.length).toBeGreaterThanOrEqual(3);
  });

  it('ships a reusable rovo:skill that the agent uses and that documents every action it depends on', () => {
    const skill = manifest.modules['rovo:skill'][0];
    expect(agent.skills).toContain(skill.key);
    const md = fs.readFileSync(path.join(root, skill.source.dir, 'SKILL.md'), 'utf8');
    expect(md.startsWith('---\nname: unsung-recognition\n')).toBe(true);
    for (const t of skill.dependencies.tools) {
      expect(actions.some((a) => a.key === t), t).toBe(true);
      expect(md).toContain(`**${t}**`);
    }
    expect(md).toMatch(/receipt rule/i);
    expect(md).toMatch(/confirm=true/);
  });

  it('declares Confluence optional so a Jira-only install never fails', () => {
    expect(manifest.app.compatibility).toEqual({ jira: { required: true }, confluence: { required: false } });
    expect(manifest.permissions.external).toBeUndefined();
  });
});
