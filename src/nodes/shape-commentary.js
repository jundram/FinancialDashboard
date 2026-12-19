// Accepts the reply only if it contains text.
const reply = $input.first().json || {};
const text = Array.isArray(reply.content) ? reply.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim() : '';
return [{ json: text ? { status: 200, body: { ok: true, text } } : { status: 502, body: { ok: false, error: 'The commentary service did not return text. Please try again.' } } }];
