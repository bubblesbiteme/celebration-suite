import test from 'node:test';
import assert from 'node:assert/strict';
import {generate, providers, validateModel, validateApiKey} from '../netlify/functions/_ai-providers.mjs';

const params = {
  provider: 'openai', apiKey: 'fixture-only-key', instructions: 'Return a draft.',
  input: 'Plan a reception.', maxTokens: 512
};

const responses = {
  output: [
    {type: 'reasoning', content: [{type: 'output_text', text: 'hidden'}]},
    {type: 'message', content: [{type: 'output_text', text: 'One'}, {type: 'output_text', text: 'Two'}]}
  ],
  usage: {input_tokens: 4, output_tokens: 10, other: 'hidden'}
};

for (const {id, model} of providers) {
  test(id + ' uses its fixed endpoint and returns only assistant text, model ID and token counts', async t => {
    const {apiKey, instructions, input, maxTokens} = params;
    const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
      assert.equal(options.method, 'POST');
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal instanceof AbortSignal);
      assert.equal(options.headers['content-type'], 'application/json');
      assert.ok(!url.includes(apiKey) && !options.body.includes(apiKey));
      const body = JSON.parse(options.body);
      if (id === 'gemini') {
        assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent');
        assert.equal(options.headers['x-goog-api-key'], apiKey);
        assert.deepEqual(body, {
          contents: [{role:'user', parts:[{text:input}]}],
          systemInstruction: {parts:[{text:instructions}]},
          generationConfig: {maxOutputTokens:maxTokens}
        });
        return Response.json({
          candidates: [{finishReason: 'STOP', content:{parts:[{thought:true, text:'hidden'}, {text:'One'}, {text:'Two'}]}}],
          usageMetadata: {promptTokenCount:4, candidatesTokenCount:6, thoughtsTokenCount:4}
        });
      }
      assert.equal(body.model, model);
      if (id === 'anthropic') {
        assert.equal(url, 'https://api.anthropic.com/v1/messages');
        assert.equal(options.headers['x-api-key'], apiKey);
        assert.ok(options.headers['anthropic-version']);
        assert.equal(body.system, instructions);
        assert.deepEqual(body.messages, [{role:'user', content:input}]);
        assert.equal(body.max_tokens, maxTokens);
        return Response.json({
          content:[{type:'text', text:'One'}, {type:'thinking', text:'hidden'}, {type:'text', text:'Two'}],
          usage: responses.usage
        });
      }
      assert.equal(body.store, false);
      assert.equal(body.max_output_tokens, maxTokens);
      assert.equal(options.headers.authorization, 'Bearer ' + apiKey);
      if (id === 'xai') {
        assert.equal(url, 'https://api.grok.com/v1/responses');
        assert.deepEqual(body.input, [{role:'system', content:instructions}, {role:'user', content:input}]);
      } else {
        assert.equal(url, 'https://api.openai.com/v1/responses');
        assert.equal(body.instructions, instructions);
        assert.equal(body.input, input);
      }
      return Response.json(responses);
    });
    const reply = await generate({...params, provider:id, model:'  '});
    assert.deepEqual(reply, {text:'One\nTwo', model, usage:{input_tokens:4, output_tokens:10}});
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test('custom model selection is honored and untrusted response metadata stays private', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    output_text:'  Suggested schedule  ', model:params.apiKey,
    usage:{input_tokens:params.apiKey, output_tokens:-1}
  }));
  const reply = await generate({...params, model:'  example-2026.12  '});
  assert.deepEqual(reply, {
    text:'Suggested schedule', model:'example-2026.12', usage:{input_tokens:null,output_tokens:null}
  });
  assert.equal(validateApiKey('  key-123456  '), 'key-123456');
  assert.equal(validateModel('openai', 'ft:my-model:org::id'), 'ft:my-model:org::id');
});

test('validation rejects invalid destinations, leaked key formats and malformed requests before fetch', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected request'); });
  for (const invalid of [
    {provider:'https://untrusted.invalid/'}, {provider:'constructor'}, {provider:['openai']},
    {model:'../test'}, {provider:'gemini', model:'test?key=abc'}, {model:'bad\nmodel'},
    {model:'sk-test-secret'}, {model:params.apiKey}, {model:{}}, {model:'a'.repeat(129)},
    {apiKey:'sk-ant-mismatch'}, {apiKey:'xai-mismatch'}, {apiKey:'AIza-mismatch'},
    {apiKey:'sk-proj-mismatch',provider:'anthropic'},
    {apiKey:''}, {apiKey:'Bearer fixture'}, {apiKey:'fixture\r\nheader'}, {apiKey:12345678},
    {maxTokens:0}, {maxTokens:8193}, {maxTokens:'ten'}, {input:[]}, {instructions:''}
  ]) {
    await assert.rejects(generate({...params,...invalid}), {status:400});
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('provider failures never return exception details or raw payloads and never retry another provider', async t => {
  const secret = params.apiKey;
  const cases = [
    [Response.json({error:{message:secret}}, {status:400}), 422],
    [Response.json({error:secret}, {status:401}), 422],
    [Response.json({error:secret}, {status:429}), 429],
    [Response.redirect('https://untrusted.invalid'), 502],
    [new Response('<html>' + secret + '</html>'), 502],
    [new Error(secret), 502],
    [new DOMException(secret, 'TimeoutError'), 504],
    [Response.json({status:'incomplete',output_text:secret}), 422],
    [Response.json({output_text:secret}), 502],
    [Response.json({output:[null, {content:'invalid'}]}), 502]
  ];
  let current;
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    if (current instanceof Error) throw current;
    return current;
  });
  for (const [result, status] of cases) {
    current = result;
    await assert.rejects(generate(params), err =>
      err.status === status && !err.message.includes(secret) && !err.cause);
  }
  assert.equal(fetch.mock.callCount(), cases.length);
});
