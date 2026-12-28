// Only these display fields are sent to the browser. URLs, authentication and
// request formats stay on the server. Never follow redirects carrying a key.
export const providers = [
  {id: 'openai', label: 'OpenAI', model: 'gpt-5.4-mini'},
  {id: 'anthropic', label: 'Anthropic Claude', model: 'claude-haiku-5-5'},
  {id: 'gemini', label: 'Google Gemini', model: 'gemini-3.8-flash'},
  {id: 'xai', label: 'Grok', model: 'grok-4.7'}
];

function failure(message, status = 400) {
  return Object.assign(new Error(message), {status});
}

export function validateApiKey(apiKey) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!/^[!-~]{8,2048}$/.test(key)) {
    throw failure('Paste the full API key from your provider without spaces or the word Bearer.');
  }
  return key;
}

export function validateModel(provider, model) {
  const option = providers.find(p => p.id === provider);
  if (!option) throw failure('Choose an AI provider from the list.');
  if (model == null || (typeof model === 'string' && !model.trim())) return option.model;
  if (typeof model !== 'string') throw failure('Enter a model ID or leave the field blank.');
  const id = model.trim();
  // The model ID is displayed in history. Keep common key formats out of it.
  if (!/^[a-z\d][a-z\d._-]{0,127}$/i.test(id) && !(provider === 'openai' && /^ft:[a-z\d:._-]{1,125}$/i.test(id))) {
    throw failure('Enter the model ID from your provider, or leave it blank to use the suggested model.');
  }
  if (/^(?:sk-|xai-|AIza|AQ\.)/i.test(id)) throw failure('Paste the API key in the API key field and leave the model ID blank.');
  return id;
}

function requestFor(provider, model, key, instructions, input, maxTokens) {
  const user = {role: 'user', content: input};
  const bearer = {authorization: 'Bearer ' + key};
  switch (provider) {
    case 'anthropic':
      return {
        url: 'https://api.anthropic.com/v1/messages',
        headers: {'x-api-key': key, 'anthropic-version': '2023-06-01'},
        body: {model, system: instructions, messages: [user], max_tokens: maxTokens}
      };
    case 'gemini':
      return {
        url: 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
        headers: {'x-goog-api-key': key},
        body: {
          systemInstruction: {parts: [{text: instructions}]},
          contents: [{role: 'user', parts: [{text: input}]}],
          generationConfig: {maxOutputTokens: maxTokens}
        }
      };
    case 'xai':
      return {
        url: 'https://api.grok.com/v1/responses',
        headers: bearer,
        body: {model, input: [{role: 'system', content: instructions}, user], max_output_tokens: maxTokens, store: false}
      };
    case 'openai':
      return {
        url: 'https://api.openai.com/v1/responses',
        headers: bearer,
        body: {model, instructions, input, max_output_tokens: maxTokens, store: false}
      };
  }
}

const list = value => Array.isArray(value) ? value : [];
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

function parse(provider, payload) {
  const candidate = payload?.candidates?.[0];
  if (payload?.status === 'incomplete' || payload?.stop_reason === 'max_tokens' || candidate?.finishReason === 'MAX_TOKENS') {
    throw failure('The answer reached the length limit. Try a shorter question or request a brief answer.', 422);
  }
  if (payload?.error || payload?.status === 'failed' || payload?.stop_reason === 'refusal' ||
      (candidate?.finishReason && candidate.finishReason !== 'STOP')) {
    throw failure('The provider could not complete the answer. Try rephrasing your question.', 422);
  }

  let parts;
  let input = payload?.usage?.input_tokens;
  let output = payload?.usage?.output_tokens;
  if (provider === 'gemini') {
    parts = list(candidate?.content?.parts).filter(p => !p?.thought).map(p => p?.text);
    input = payload?.usageMetadata?.promptTokenCount;
    output = payload?.usageMetadata?.candidatesTokenCount;
    if (count(output) !== null) output += count(payload?.usageMetadata?.thoughtsTokenCount) ?? 0;
  } else if (provider === 'anthropic') {
    parts = list(payload?.content).filter(p => p?.type === 'text').map(p => p.text);
  } else {
    parts = list(payload?.output)
      .filter(item => !item?.type || item.type === 'message')
      .flatMap(item => list(item?.content))
      .filter(p => p?.type === 'output_text').map(p => p.text);
    if (!parts.length) parts = [payload?.output_text];
  }

  const text = parts.filter(p => typeof p === 'string').join('\n').trim();
  if (!text) throw failure('The provider returned no answer. Try a different question or text model.', 502);
  return {text, usage: {input_tokens: count(input), output_tokens: count(output)}};
}

// Upstream error messages may contain key fragments or event data.
function providerFailure(status) {
  if (status === 401 || status === 403) return failure('The provider denied access. Check your API key and permission to use this model.', 422);
  if (status === 402 || status === 429) return failure('Check your provider’s API balance and usage limits, then try again.', 429);
  if (status === 400 || status === 404 || status === 422) return failure('The provider rejected the request. Check your key and model ID, or try the suggested model.', 422);
  if (status === 408 || status === 504) return failure('The AI provider took too long. Try a shorter question in a moment.', 504);
  return failure('Could not reach the AI provider. Try again in a moment.', 502);
}

export async function generate({provider, model, apiKey, instructions, input, maxTokens = 1800}) {
  const id = validateModel(provider, model);
  const key = validateApiKey(apiKey);
  // Block obvious copy/paste mistakes before a credential reaches the wrong
  // vendor. Unknown formats are left for the selected provider to validate.
  const expected = /^sk-ant-/.test(key) ? 'anthropic'
    : /^sk-(?:proj-|svcacct-)/.test(key) ? 'openai'
    : /^(?:AIza|AQ\.)/.test(key) ? 'gemini'
    : /^xai-/.test(key) ? 'xai' : null;
  if (expected && expected !== provider) throw failure('This key appears to belong to another AI provider. Check your selection and paste the matching key.');
  if (id.includes(key)) throw failure('Keep your API key out of the model ID field.');
  if (typeof input !== 'string' || !input.trim() || typeof instructions !== 'string' || !instructions.trim()) {
    throw failure('Enter a question for the event assistant.');
  }
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 8192) throw failure('Invalid response length.');
  const {url, headers, body} = requestFor(provider, id, key, instructions, input, maxTokens);
  const signal = AbortSignal.timeout(22000);
  let response, payload;
  try {
    response = await fetch(url, {
      method: 'POST', headers: {...headers, 'content-type': 'application/json'},
      body: JSON.stringify(body), redirect: 'error', signal
    });
    if (response.ok) payload = await response.json();
  } catch (error) {
    const timeout = signal.aborted || error?.name === 'TimeoutError' || error?.name === 'AbortError';
    throw providerFailure(timeout ? 504 : 502);
  }
  if (!response.ok) throw providerFailure(response.status);
  const result = parse(provider, payload);
  if (result.text.includes(key)) throw failure('The answer could not be displayed safely. Try again.', 502);
  return {...result, model: id};
}
