// Server side of nsdeploy-actions-v1: the protocol PeerClient (and the open
// peers we call, e.g. MetroPass) already speak. Until now our own bridge
// spoke a made-up {id,action,args} dialect, so no peer could call us back.
export const PROTOCOL = 'nsdeploy-actions-v1';

export function catalogOf(actions) {
  return actions.map(({execute, ...meta}) => meta);
}

// ctx: {origin, topLevel, hasOpener}
export async function handleRequest(actions, msg, ctx = {}) {
  const {id, type} = msg || {};
  try {
    if (type === 'catalog') return {id, ok: true, value: catalogOf(actions)};
    if (type !== 'execute') throw new Error('unknown request type');
    const action = actions.find(a => a.name === msg.name);
    if (!action) throw new Error('unknown action: ' + msg.name);
    const allowed = action.callerOrigins || [];
    if (ctx.origin && !allowed.includes('*') && !allowed.includes(ctx.origin))
      throw new Error('caller origin not allowed');
    // Irreversible actions only run in a top-level window the caller opened,
    // where the human confirms on this origin (same rule MetroPass applies).
    if (action.effect === 'irreversible' && !(ctx.topLevel && ctx.hasOpener))
      throw new Error('irreversible action requires confirmation window on seller origin');
    return {id, ok: true, value: await action.execute(msg.args || {})};
  } catch (err) {
    return {id, ok: false, error: String(err?.message || err)};
  }
}

export function installBridge(actions) {
  const ready = {protocol: PROTOCOL, type: 'ready'};
  const announce = () => {
    if (window.parent !== window) window.parent.postMessage(ready, '*');
    if (window.opener) window.opener.postMessage(ready, '*');
  };
  addEventListener('message', e => {
    if (e.data?.protocol !== PROTOCOL || e.data?.type !== 'connect') return;
    const port = e.ports?.[0];
    if (!port) return;
    const ctx = {origin: e.origin, topLevel: window.parent === window, hasOpener: !!window.opener};
    port.onmessage = async ev => port.postMessage(await handleRequest(actions, ev.data, ctx));
    port.start?.();
  });
  announce();
}
