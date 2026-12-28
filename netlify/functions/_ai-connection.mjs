import {createHash,randomUUID} from 'node:crypto';
import {encrypt,decrypt} from './_crypto.mjs';
import {supabase} from './_shared.mjs';
import {providers,generate,validateApiKey,validateModel} from './_ai-providers.mjs';

const error=(message,status=400)=>Object.assign(new Error(message),{status});
const unavailable=()=>error('Could not access your AI connection. Please try again.',503);

// Only the authenticated principal may operate this connection. Include the
// role namespace so matching IDs in the two user tables cannot share a key.
function scope(ctx) {
  const identity=[ctx.tenant.id,ctx.client?'client':'planner',ctx.user.id];
  const kind='ai-private-'+createHash('sha256').update(JSON.stringify(identity)).digest('hex');
  return {kind,query:`tenant_integrations?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&kind=eq.${kind}`};
}

async function read(ctx) {
  const {kind,query}=scope(ctx);
  const rows=await supabase(query+'&select=config_encrypted&limit=1').catch(()=>{throw unavailable()});
  if (!Array.isArray(rows)) throw unavailable();
  if (!rows.length) return null;
  try {
    const config=JSON.parse(decrypt(rows[0].config_encrypted));
    if (config.kind!==kind || !config.version || !config.apiKey) throw Error();
    validateModel(config.provider,config.model);
    return config;
  } catch {
    return {broken:true};
  }
}

function summary(ctx,config) {
  const platform=!ctx.client && Boolean(process.env.OPENAI_API_KEY);
  const fallback=platform && !config ? {provider:'openai',model:validateModel('openai',process.env.OPENAI_MODEL),version:'platform'} : null;
  const active=config?.broken ? null : config || fallback;
  return {
    providers,platform,broken:Boolean(config?.broken),
    active:active?{provider:active.provider,model:active.model,version:active.version,personal:Boolean(config)}:null
  };
}

export async function connectionAction(ctx,body,enabled) {
  const {kind,query}=scope(ctx);
  if (body.action==='connection') return summary(ctx,await read(ctx));
  if (body.action==='disconnect') {
    await supabase(query,{method:'DELETE',prefer:'return=minimal'}).catch(()=>{throw unavailable()});
    return summary(ctx,null);
  }
  if (body.action!=='connect') return null;
  if (!enabled) throw error('AI is disabled for this event.',403);
  const provider=body.provider;
  if (!providers.some(p=>p.id===provider)) throw error('Choose a supported provider.');
  const model=validateModel(provider,body.model);
  const apiKey=validateApiKey(body.apiKey);
  const config={kind,provider,model,apiKey,version:randomUUID()};
  const config_encrypted=encrypt(JSON.stringify(config));
  // Test with a fixed prompt only. A failed check must leave the previous key intact.
  await generate({...config,instructions:'This is a connection test. Respond only with OK.',input:'Reply OK.',maxTokens:512});
  await supabase('tenant_integrations?on_conflict=tenant_id,kind',{
    method:'POST',prefer:'resolution=merge-duplicates,return=minimal',
    body:{tenant_id:ctx.tenant.id,kind,provider,config_encrypted,status:'configured',updated_at:new Date().toISOString()}
  }).catch(()=>{throw unavailable()});
  const saved=await read(ctx);
  if (saved?.version!==config.version) throw error('Could not confirm this connection. Refresh and check the provider before asking a question.',409);
  return summary(ctx,saved);
}

export async function connectionFor(ctx,expected) {
  const saved=await read(ctx);
  if (saved?.broken) throw error('Reconnect your AI provider or disconnect this key.',409);
  const active=summary(ctx,saved).active;
  if (!active) throw error('Connect your own AI provider before asking a question.',409);
  // Legacy planners can continue using the platform default. Never silently
  // switch personal accounts or providers after a change in another browser.
  if ((saved || expected!==undefined) && active.version!==expected)
    throw error('Your AI connection changed. Reload this page to confirm the provider.',409);
  return {provider:active.provider,model:active.model,apiKey:saved?.apiKey||process.env.OPENAI_API_KEY};
}
