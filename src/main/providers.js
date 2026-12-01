import OpenAI from 'openai';

const textFile = file => Buffer.from(file.data, 'base64').toString('utf8');
const auth = key => {
  if (!key) throw new Error('Save an OpenAI API key in Settings.');
  return new OpenAI({apiKey:key, baseURL:'https://api.openai.com/v1', maxRetries:0, timeout:120_000});
};

export function publicError(error) {
  if (error.name === 'AbortError' || error.name === 'APIUserAbortError') return 'Generation stopped.';
  if (error.status === 401 || error.status === 403) return 'The provider refused access. Check your API key and model permissions.';
  if (error.status === 404) return 'Model unavailable. Refresh the model list and choose an installed or supported model.';
  if (error.status === 429) return 'The provider returned a rate or quota limit. Check usage and try again.';
  if (error.status === 400 || error.status === 422) return 'The model rejected this request. Check model capabilities and remove incompatible attachments.';
  if (error.name === 'APIConnectionError' || error.name === 'APIConnectionTimeoutError' || error.name === 'TimeoutError') {
    return 'Provider connection failed or timed out. Check your connection and retry.';
  }
  if (error.name === 'APIError' || (error.status && error.status >= 500)) return 'The provider is temporarily unavailable.';
  return error instanceof ProviderError ? error.message : 'The operation failed. Check the provider and try again.';
}
export class ProviderError extends Error {}

function assertLocalModel(model) {
  if (/(?:[-:]cloud)(?=$|:)/i.test(model)) throw new ProviderError('Choose an installed local model. Cloud-tagged Ollama models are excluded.');
}

async function localFetch(port, path, options = {}) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {...options, redirect:'error',
      signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(8000)});
    if (!response.ok) throw Object.assign(new Error(), {status: response.status});
    return response;
  } catch (error) {
    if (error.status || error.name === 'AbortError' || error.name === 'TimeoutError') throw error;
    throw new ProviderError('Ollama is unavailable. Start the Ollama desktop app or run ollama serve.');
  }
}

export async function* readNDJSON(stream) {
  if (!stream) throw new ProviderError('The provider returned an empty stream.');
  const decoder = new TextDecoder();
  let pending = '';
  for await (const bytes of stream) {
    pending += decoder.decode(bytes, {stream:true});
    let newline;
    while ((newline = pending.indexOf('\n')) >= 0) {
      const line = pending.slice(0, newline).trim();
      pending = pending.slice(newline + 1);
      if (line) yield JSON.parse(line);
    }
    if (pending.length > 2_000_000) throw new ProviderError('The provider sent an oversized stream frame.');
  }
  pending += decoder.decode();
  if (pending.trim()) yield JSON.parse(pending);
}

export function openAIInput(messages) {
  return messages.map(({role, content, attachments}) => role === 'assistant' ? {role, content} : {
    role,
    content: [
      {type:'input_text', text: content || 'Review the attached context.'},
      ...attachments.map(file => {
        if (file.type === 'application/pdf') return {type:'input_file', filename:file.name, file_data:`data:${file.type};base64,${file.data}`};
        if (file.type === 'text/plain') return {type:'input_text', text:`Attachment: ${file.name}\n${textFile(file)}`};
        return {type:'input_image', image_url:`data:${file.type};base64,${file.data}`, detail:'auto'};
      })
    ]
  });
}

export function ollamaInput(messages) {
  return messages.map(({role, content, attachments}) => {
    if (attachments.some(item => item.type === 'application/pdf')) {
      throw new ProviderError('Ollama does not accept PDFs here. Attach a text extract or image instead.');
    }
    const images = attachments.filter(item => item.type.startsWith('image/')).map(item => item.data);
    const text = attachments.filter(item => item.type === 'text/plain').map(item => `Attachment: ${item.name}\n${textFile(item)}`);
    return {role, content:[content, ...text].join('\n\n'), ...(images.length ? {images} : {})};
  });
}

const providers = {
  openai: {
    async models(key) {
      if (!key) throw new ProviderError('Save an OpenAI API key in Settings.');
      const result = await auth(key).models.list();
      return result.data.map(item => item.id).sort();
    },
    async stream({key, model, messages, settings, signal, emit}) {
      if (!key) throw new ProviderError('Save an OpenAI API key in Settings.');
      const stream = await auth(key).responses.create({
        model, input:openAIInput(messages), instructions:settings.system || undefined,
        stream:true, store:false, max_output_tokens:settings.maxOutput
      }, {signal});
      for await (const event of stream) {
        if (event.type === 'response.output_text.delta' || event.type === 'response.refusal.delta') emit(event.delta);
        if (event.type === 'response.failed' || event.type === 'error') throw new ProviderError('OpenAI could not finish that response. Try again.');
        if (event.type === 'response.completed' || event.type === 'response.incomplete') {
          const usage = event.response.usage;
          return [usage?.input_tokens ?? 0, usage?.output_tokens ?? 0];
        }
      }
      throw new ProviderError('The OpenAI stream ended before completion. Retry the prompt.');
    }
  },
  ollama: {
    async models(_key, port) {
      const result = await (await localFetch(port, '/api/tags')).json();
      return (result.models ?? []).map(item => item.name).filter(name => !/(?:[-:]cloud)(?=$|:)/i.test(name)).sort();
    },
    async stream({model, messages, settings, signal, emit}) {
      assertLocalModel(model);
      const context = ollamaInput(messages);
      if (settings.system) context.unshift({role:'system', content:settings.system});
      const response = await localFetch(settings.ollamaPort, '/api/chat', {
        method:'POST', headers:{'Content-Type':'application/json'}, signal,
        body:JSON.stringify({model, messages:context, stream:true, options:{num_predict:settings.maxOutput}})
      });
      for await (const event of readNDJSON(response.body)) {
        if (event.error) throw new ProviderError('Ollama could not process the request. Check the model and attached context.');
        if (event.message?.content) emit(event.message.content);
        if (event.done) return [event.prompt_eval_count ?? 0, event.eval_count ?? 0];
      }
      throw new ProviderError('The Ollama stream ended before completion. Retry the prompt.');
    }
  }
};
export const providerFor = name => providers[name];

export async function transcribe(key, model, bytes, mime) {
  if (!key || !model) throw new ProviderError('Set an OpenAI API key and transcription model in Settings.');
  const suffix = mime.includes('mp4') ? 'mp4' : mime.includes('ogg') ? 'ogg' : 'webm';
  const file = new File([Buffer.from(bytes)], `recording.${suffix}`, {type:mime});
  return (await auth(key).audio.transcriptions.create({file, model})).text;
}
