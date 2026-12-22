import { mockCloud } from '../../shared/test/cloud.mjs';

// A legacy cloud studio identified by its content even though the API labels it as a ray bench.
export async function mockStudio(q) {
  const studio = { id: 'bcad', name: 'Routed studio', tool: 'jekray', workspace_id: 'w_me', version: 1, updated_at: Date.now(),
    content: JSON.stringify({ format: 'jekcad', version: 1, name: 'Routed studio', units: 'mm', variables: [], features: [], rollback: null, parts: {} }) };
  await q.addInitScript(() => { window.__opened = []; window.open = (u, n) => { window.__opened.push([u, n]); return { focus() {} }; }; });
  return mockCloud(q, studio);
}
