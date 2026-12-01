import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUp, AudioLines, Camera, Check, ChevronDown, ChevronUp, Copy, Download, EyeOff, FileText, Maximize2, Mic, Minus, PanelLeft, Paperclip, Pencil, Pin, Plus, RotateCcw, Search, Settings2, Square, Trash2, X } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import Settings from './Settings.jsx';
import { useAudio } from './useAudio.js';
import logo from '../../resources/branding/g-white.svg';
import 'katex/dist/katex.min.css';
import './style.css';

const api = window.gruppey;
const fresh = () => ({id:crypto.randomUUID(), title:'New conversation', pinned:false, created:Date.now(), updated:Date.now(), messages:[]});
const inOrder = (a,b) => Number(b.pinned)-Number(a.pinned) || b.updated-a.updated;
const imageURL = item => `data:${item.type};base64,${item.data}`;
const isImage = item => item.type.startsWith('image/');
const button = (Icon,label,action,props={}) => <button type="button" title={label} aria-label={label} onClick={action} className="icon" {...props}><Icon size={17}/></button>;
function titleFromPrompt(prompt) {
  const clean = prompt.replace(/\s+/g,' ').trim();
  if (!clean) return 'Attached context';
  if (clean.length <= 55) return clean;
  const prefix = clean.slice(0,55);
  const lastSpace = prefix.lastIndexOf(' ');
  return (lastSpace > 30 ? prefix.slice(0,lastSpace) : prefix).trimEnd() + '…';
}

const makeMessage = (role,content,attachments=[]) => ({id:crypto.randomUUID(),role,content,attachments});

function Message({item, onEdit, onRetry, report}) {
  const [copied,setCopied] = useState(false);
  async function copy(value) {
    try { await api.copy(value); setCopied(true); setTimeout(() => setCopied(false), 1200); }
    catch (error) { report(error.message); }
  }
  return <article className={'message '+item.role}>
    <div className="message-head">{item.role === 'assistant' ? <><img src={logo} alt=""/> gruppey.</> : 'You'}</div>
    {!!item.attachments.length && <div className="message-files">{item.attachments.map((file,index) => isImage(file)
      ? <img key={index} src={imageURL(file)} alt={file.name}/>
      : <span key={index}><FileText size={14}/>{file.name}</span>)}</div>}
    <div className="message-body">
      {item.role === 'user' ? <div className="verbatim">{item.content}</div> :
        <Markdown skipHtml remarkPlugins={[remarkGfm,remarkMath]} rehypePlugins={[rehypeKatex,rehypeHighlight]} components={{
          a:({children}) => <span className="text-link">{children}</span>,
          img:({alt}) => <span>{alt || '[Image]'}</span>,
          pre:({node,children}) => {
            const plain = node.children.flatMap(function read(child) {
              return child.type === 'text' ? [child.value] : (child.children ?? []).flatMap(read);
            }).join('');
            return <div className="code-frame"><button aria-label="Copy code" onClick={() => copy(plain)}><Copy size={13}/> Copy code</button><pre>{children}</pre></div>;
          }
        }}>{item.content}</Markdown>}
    </div>
    <div className="message-actions">
      {item.content && button(copied ? Check : Copy,copied ? 'Copied' : 'Copy message',() => copy(item.content))}
      {onEdit && button(Pencil,'Edit and resubmit',onEdit)}
      {onRetry && button(RotateCcw,'Regenerate response',onRetry)}
    </div>
  </article>;
}

function App() {
  const [data,setData] = useState(null);
  const [chats,setChats] = useState([]);
  const [chat,setChat] = useState(fresh);
  const [temporary,setTemporary] = useState(false);
  const [mode,setMode] = useState('full');
  const [draft,setDraft] = useState('');
  const [files,setFiles] = useState([]);
  const [captureHistory,setCaptureHistory] = useState([]);
  const [edit,setEdit] = useState(null);
  const [query,setQuery] = useState('');
  const [error,setError] = useState('');
  const [settingsOpen,setSettingsOpen] = useState(false);
  const [sources,setSources] = useState(null);
  const [captureInFlight,setCaptureInFlight] = useState(false);
  const [preview,setPreview] = useState(null);
  const [reading,setReading] = useState(false);
  const [chatMenu,setChatMenu] = useState(false);
  const [renaming,setRenaming] = useState(false);
  const [title,setTitle] = useState('');
  const [generation,setGeneration] = useState(null);
  const [contextOpen,setContextOpen] = useState(false);
  const [includeHistory,setIncludeHistory] = useState(true);
  const [includePriorFiles,setIncludePriorFiles] = useState(false);
  const job = useRef(null);
  const scroll = useRef(null);
  const input = useRef(null);
  const upload = useRef(null);
  const latest = useRef({});
  const report = message => setError(message);
  const audio = useAudio(api,data?.settings,text => setDraft(previous => [previous,text].filter(Boolean).join('\n')),report);

  useEffect(() => {
    api.state().then(initial => {
      setData(initial); setChats(initial.chats); setMode(initial.mode);
      if (initial.chats.length) setChat(initial.chats[0]);
    }).catch(failure => report(failure.message));
    return api.generation(event => latest.current.event?.(event));
  },[]);
  useEffect(() => api.shortcut(name => latest.current.shortcut?.(name)),[]);
  useEffect(() => {
    const view = scroll.current;
    if (view && view.scrollHeight-view.scrollTop-view.clientHeight < 300) view.scrollTop = view.scrollHeight;
  },[chat.messages,generation]);
  useEffect(() => {
    const view = scroll.current;
    if (view) view.scrollTop = view.scrollHeight;
  },[chat.id,mode]);

  async function resize(target) {
    try { setMode(await api.mode(target)); }
    catch (failure) { report(failure.message); }
  }
  async function persist(next, ephemeral = temporary) {
    if (ephemeral) return;
    try {
      await api.saveChat(next);
      setChats(previous => [...previous.filter(item => item.id !== next.id),next]);
    } catch (failure) { report(failure.message); }
  }
  function attach(file, fromCapture = false) {
    if (!file) return;
    setFiles(previous => previous.length < 6 ? [...previous,file] : previous);
    if (fromCapture) {
      setCaptureHistory(previous => [file,...previous].slice(0,8));
      if (mode === 'compact') void resize('expanded');
    }
  }
  async function addFile(file) {
    if (!file) return;
    const kind = file.type || (/\.(md|txt)$/i.test(file.name) ? 'text/plain' : '');
    if (!['image/png','image/jpeg','application/pdf','text/plain'].includes(kind)) return report('Choose a PNG, JPG, PDF, or text file.');
    if (file.size > 5_000_000 || !file.size) return report('Choose a file between 1 byte and 5 MB.');
    if (files.length >= 6) return report('Remove an attachment before adding another.');
    let bytes = new Uint8Array(await file.arrayBuffer());
    let name = file.name;
    let mediaType = kind;
    const magic = [...bytes.subarray(0,8)].map(byte => byte.toString(16).padStart(2,'0')).join('');
    const signatures = {'image/png':'89504e470d0a1a0a','image/jpeg':'ffd8ff','application/pdf':'255044462d'};
    if (signatures[kind] && !magic.startsWith(signatures[kind])) return report('The attachment does not match its file type.');
    if (kind.startsWith('image/')) {
      const bitmap = await createImageBitmap(file);
      try {
        const ratio = Math.min(1,1280/bitmap.width,960/bitmap.height);
        if (ratio < 1) {
          const canvas = new OffscreenCanvas(Math.max(1,Math.round(bitmap.width*ratio)),Math.max(1,Math.round(bitmap.height*ratio)));
          const context = canvas.getContext('2d',{alpha:false});
          context.fillStyle = '#fff';
          context.fillRect(0,0,canvas.width,canvas.height);
          context.drawImage(bitmap,0,0,canvas.width,canvas.height);
          const scaled = await canvas.convertToBlob({type:'image/jpeg',quality:.88});
          bytes = new Uint8Array(await scaled.arrayBuffer());
          name = name.replace(/\.[^.]+$/,'') + '.jpg';
          mediaType = 'image/jpeg';
        }
      } finally { bitmap.close(); }
    }
    const b64 = typeof bytes.toBase64 === 'function' ? bytes.toBase64() :
      btoa(Array.from(bytes,byte => String.fromCharCode(byte)).join(''));
    attach({name:name.slice(0,200),type:mediaType,data:b64});
  }
  async function extractText(file) {
    setReading(true);
    try {
      const text = await api.ocr(file);
      if (!text.trim()) {setPreview(null); return report('No text was found in this image.');}
      setDraft(previous => [previous,text].filter(Boolean).join('\n'));
      setPreview(null);
      input.current?.focus();
    } catch (failure) {setPreview(null);report(failure.message);}
    finally {setReading(false);}
  }
  async function captureRegion() {
    if (captureInFlight) return;
    setCaptureInFlight(true);
    try { attach(await api.region(),true); }
    catch (failure) { report(failure.message); }
    finally { setCaptureInFlight(false); }
  }
  async function pickSources() {
    if (captureInFlight) return;
    setCaptureInFlight(true);
    try { setSources(await api.sources()); }
    catch (failure) { report(failure.message); }
    finally { setCaptureInFlight(false); }
  }
  function resetComposer() { setDraft('');setFiles([]);setEdit(null);setError('');setChatMenu(false);setRenaming(false); }
  function openChat(item, ephemeral = false) {
    if (job.current) return report('Stop the current response before switching conversations.');
    if (audio.state !== 'idle') return report('Finish or discard the recording before switching conversations.');
    resetComposer();setTemporary(ephemeral);setChat(item);setIncludeHistory(true);setIncludePriorFiles(false);setContextOpen(false);
  }
  function recordToggle() {
    if (audio.state === 'recording') audio.stop();
    else if (audio.state === 'idle') { if (mode === 'compact') void resize('expanded'); void audio.start(); }
  }
  async function submit(retry) {
    if (job.current || !data) return;
    if (!retry && !draft.trim() && !files.length) return;
    if (!data.settings.models[data.settings.provider]) {
      if (mode === 'compact') await resize('expanded');
      setSettingsOpen(true);return report('Choose a model to send this prompt.');
    }
    const text = draft.trim();
    const userIndex = retry ? chat.messages.findLastIndex(message => message.role === 'user') : edit;
    if (retry && userIndex < 0) return;
    let messages = retry ? chat.messages.slice(0,userIndex+1) :
      [...(edit === null ? chat.messages : chat.messages.slice(0,edit)),makeMessage('user',text,files)];
    if (messages.length >= 499) return report('This conversation is full. Start a new one.');
    const selected = (includeHistory ? messages.slice(-data.settings.contextTurns) : messages.slice(-1))
      .map((message,index,list) => index === list.length - 1 || includePriorFiles ? message : {...message,attachments:[]});
    while (selected.length > 1 && selected.flatMap(item => item.attachments).reduce((sum, item) => sum + item.data.length,0) > 13_000_000) selected.shift();
    if (selected.flatMap(item => item.attachments).reduce((sum,item) => sum + item.data.length,0) > 13_000_000) return report('Remove large attachments from this prompt.');
    const pending = {
      id:crypto.randomUUID(), response:makeMessage('assistant',''),
      chat:{...chat,title:chat.title === 'New conversation' ? titleFromPrompt(text) : chat.title,updated:Date.now(),messages},
      temporary
    };
    job.current = pending;
    setChat(pending.chat);setGeneration('');resetComposer();setContextOpen(false);
    if (mode === 'compact') void resize('expanded');
    void persist(pending.chat,temporary);
    try { await api.generate({id:pending.id,messages:selected}); }
    catch (failure) {
      if (job.current?.id === pending.id) { job.current=null;setGeneration(null);report(failure.message); }
    }
  }
  latest.current.event = event => {
    const pending = job.current;
    if (pending?.id !== event.id) return;
    if (event.type === 'delta') {
      pending.response.content += event.delta;
      setGeneration(pending.response.content);
      return;
    }
    job.current = null;
    setGeneration(null);
    if (event.usage) setData(previous => ({...previous,usage:event.usage}));
    if (event.type === 'error') report(event.error);
    if (pending.response.content) {
      const next = {...pending.chat, updated:Date.now(), messages:[...pending.chat.messages,pending.response]};
      setChat(next);void persist(next,pending.temporary);
      if (event.type === 'done' && data?.settings.speak && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(pending.response.content));
      }
    }
  };
  latest.current.shortcut = name => {
    if (!data || settingsOpen) return;
    if (name === 'focus') input.current?.focus();
    if (name === 'capture') void captureRegion();
    if (name === 'record') recordToggle();
    if (name === 'newChat') openChat(fresh());
  };

  async function updateSettings(next) {
    try {
      const result = await api.saveSettings(next);
      const state = await api.state();
      setData(previous => ({...previous,...result,usage:state.usage}));
      setChats(state.chats);setSettingsOpen(false);
    } catch (failure) { report(failure.message); }
  }
  async function changeChat(next) { setChat(next); await persist(next); }
  async function removeChat() {
    if (job.current || audio.state !== 'idle') return;
    try { if (!temporary) await api.deleteChat(chat.id);setChats(previous => previous.filter(item => item.id !== chat.id));openChat(fresh()); }
    catch (failure) { report(failure.message); }
  }
  async function clearHistory() {
    if (job.current || audio.state !== 'idle') return report('Finish the active request or recording first.');
    try { await api.clearChats();setChats([]);openChat(fresh());setCaptureHistory([]); }
    catch (failure) { report(failure.message); }
  }
  function escape(event) {
    if (event.key === 'Escape') {
      if (preview) setPreview(null);
      else if (sources) { setSources(null);void api.clearSources(); }
      else if (settingsOpen) setSettingsOpen(false);
      else if (contextOpen) setContextOpen(false);
      else if (mode !== 'compact' && audio.state === 'idle') void resize('compact');
      else if (audio.state === 'idle') void api.hide();
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !settingsOpen) {event.preventDefault();void submit(false);}
  }
  if (!data) return <div className="boot"><img src={logo} alt="Gruppey"/>{error || 'Loading Gruppey…'}</div>;
  const providerLabel = data.settings.provider === 'ollama' ? 'Ollama · Local' : 'OpenAI · Cloud';
  const model = data.settings.models[data.settings.provider];
  const history = chats.filter(item => !query || [item.title,...item.messages.map(message => message.content)].some(text => text.toLowerCase().includes(query.toLowerCase()))).sort(inOrder);
  const audioBusy = audio.state !== 'idle';

  return <div className={`shell ${mode} ${data.settings.animations ? '' : 'no-motion'}`} style={{'--chat-font':data.settings.font+'px'}} onKeyDown={escape}>
    <header className="topbar">
      <div className="wordmark"><img src={logo} alt=""/><span>gruppey.</span></div>
      {mode !== 'compact' && <div className="top-context">{mode === 'full' ? 'Desktop assistant' : 'Overlay'}</div>}
      <div className="window-actions">
        {button(mode === 'compact' ? ChevronUp : ChevronDown,mode === 'compact' ? 'Expand overlay' : 'Compact overlay',() => resize(mode === 'compact' ? 'expanded' : 'compact'),{disabled:audioBusy && mode !== 'compact'})}
        {mode !== 'compact' && button(mode === 'full' ? PanelLeft : Maximize2,mode === 'full' ? 'Expanded overlay' : 'Full application',() => resize(mode === 'full' ? 'expanded' : 'full'))}
        {button(Settings2,'Settings',async () => {if (mode === 'compact') await resize('expanded');setSettingsOpen(true);})}
        {button(Minus,'Minimize',() => api.minimize())}
        {button(EyeOff,'Hide Gruppey',() => api.hide())}
      </div>
    </header>

    <div className="workspace">
      {mode === 'full' && <aside className="sidebar">
        <button className="primary new" onClick={() => openChat(fresh())}><Plus size={17}/> New conversation</button>
        <button className="temporary" onClick={() => openChat(fresh(),true)}><EyeOff size={15}/> Temporary conversation</button>
        <label className="search"><Search size={15}/><input placeholder="Search conversations" value={query} onChange={e => setQuery(e.target.value)}/></label>
        <div className="history-label">CONVERSATIONS</div>
        <div className="history">{history.map(item => <button key={item.id} className={item.id === chat.id ? 'current' : ''} onClick={() => openChat(item)}>{item.pinned ? <Pin size={14}/> : <FileText size={14}/>}<span>{item.title}</span></button>)}
          {!history.length && <span className="muted history-empty">{query ? 'No matching conversations' : 'No saved conversations yet'}</span>}
        </div>
        <button className="provider" onClick={() => setSettingsOpen(true)}><span className={model ? 'status-dot ready' : 'status-dot'}/><span><b>{providerLabel}</b><small>{model || 'Choose a model'}</small></span><Settings2 size={15}/></button>
      </aside>}

      <main className="conversation">
        {mode !== 'compact' && <>
          <div className="timeline-head">
            {renaming ? <form onSubmit={e => {e.preventDefault();if (title.trim()) void changeChat({...chat,title:title.trim().slice(0,100)});setRenaming(false);}}><input value={title} onChange={e => setTitle(e.target.value)} autoFocus aria-label="Conversation title"/><button aria-label="Save title"><Check size={15}/></button></form> :
              <div className="timeline-title">{temporary && <EyeOff size={14}/>}<span>{temporary ? 'Temporary conversation' : chat.title}</span></div>}
            <div className="timeline-tools">
              {mode === 'expanded' && button(Plus,'New conversation',() => openChat(fresh()))}
              {button(ChevronDown,'Conversation actions',() => setChatMenu(!chatMenu))}
            </div>
            {chatMenu && <div className="popover">
              <button onClick={() => openChat(fresh(),true)}><EyeOff size={14}/> Temporary conversation</button>
              {!!chat.messages.length && <>
                <button onClick={() => {setTitle(chat.title);setRenaming(true);setChatMenu(false);}}><Pencil size={14}/> Rename</button>
                {!temporary && <button onClick={() => {void changeChat({...chat,pinned:!chat.pinned});setChatMenu(false);}}><Pin size={14}/> {chat.pinned ? 'Unpin' : 'Pin'}</button>}
                {['md','json'].map(format => <button key={format} onClick={() => {api.exportChat({chat,format}).catch(f => report(f.message));setChatMenu(false);}}><Download size={14}/> Export {format === 'md' ? 'Markdown' : 'JSON'}</button>)}
                <button onClick={() => {setChatMenu('confirm');}}><Trash2 size={14}/> Delete conversation</button>
                {chatMenu === 'confirm' && <button onClick={removeChat}>Confirm deletion</button>}
              </>}
            </div>}
          </div>
          <div className="timeline" ref={scroll}>
            {!chat.messages.length && <div className="empty">
              <div className="hero-mark"><img src={logo} alt=""/></div>
              <p className="eyebrow">IN GOOD COMPANY</p>
              <h1>A second set of eyes.</h1>
              <p>Ask a question, add a screenshot, or talk it through.</p>
              <div className="quick-actions">
                <button onClick={captureRegion} disabled={captureInFlight}><Camera size={16}/> Capture region</button>
                <button onClick={() => upload.current.click()}><Paperclip size={16}/> Attach a file</button>
                <button onClick={recordToggle}><Mic size={16}/> Dictate</button>
              </div>
            </div>}
            {chat.messages.map((item,index) => <Message key={item.id} item={item} report={report}
              onEdit={item.role === 'user' && generation === null ? () => {setDraft(item.content);setFiles(item.attachments);setEdit(index);input.current.focus();} : null}
              onRetry={item.role === 'assistant' && index === chat.messages.length-1 && generation === null ? () => submit(true) : null}/>)}
            {generation !== null && (generation ? <Message item={makeMessage('assistant',generation)} report={report}/> :
              <div className="thinking"><img src={logo} alt=""/> Working on it…</div>)}
          </div>
        </>}
        <div className="compose-zone">
          {error && <div className="error" role="alert"><span>{error}</span>{generation === null && chat.messages.at(-1)?.role === 'user' && <button onClick={() => submit(true)}>Retry</button>}{button(X,'Dismiss message',() => setError(''))}</div>}
          {audioBusy && <div className="audio-bar" role="status">
            <AudioLines size={16}/>{audio.state === 'recording' ? <><span>Recording · Get consent from everyone present</span><meter min="0" max="1" value={audio.level}/><button onClick={() => audio.stop()}>Stop</button></> : audio.state === 'review' ? <><span>Recording ready</span><button onClick={audio.send}>Transcribe with OpenAI</button></> : <span>Transcribing…</span>}
            {audio.state !== 'transcribing' && button(Trash2,'Discard recording',() => audio.stop(true))}
            {audio.live && <div className="live-text">{audio.live}</div>}
          </div>}
          {edit !== null && <div className="edit-indicator">Editing a message {button(X,'Cancel editing',resetComposer)}</div>}
          {!!files.length && <div className="attachments">{files.map((file,index) => <div key={index} className="attachment">
            <button title={file.name} onClick={() => setPreview(file)}>{isImage(file) ? <img src={imageURL(file)} alt=""/> : <FileText size={15}/>}<span>{file.name}</span></button>
            {button(X,'Remove attachment',() => setFiles(previous => previous.filter((_,i) => i !== index)))}
          </div>)}<button className="clear-attachments" onClick={() => setFiles([])}>Clear context</button></div>}
          {contextOpen && mode !== 'compact' && <div className="context-options">
            <label><input type="checkbox" checked={includeHistory} onChange={event => setIncludeHistory(event.target.checked)}/> Include recent conversation</label>
            <label><input type="checkbox" checked={includePriorFiles && includeHistory} disabled={!includeHistory} onChange={event => setIncludePriorFiles(event.target.checked)}/> Include earlier attachments</label>
          </div>}
          <form className="composer" onSubmit={event => {event.preventDefault();void submit(false);}}>
            <input ref={upload} type="file" hidden accept="image/png,image/jpeg,application/pdf,text/plain,.md" onChange={e => {void addFile(e.target.files?.[0]).catch(f => report(f.message));e.target.value='';}}/>
            <textarea ref={input} value={draft} onChange={e => setDraft(e.target.value)} maxLength={100000} rows={mode === 'compact' ? 1 : 2} placeholder={mode === 'compact' ? 'Ask Gruppey…' : 'Ask anything…'} aria-label="Prompt"/>
            <div className="compose-tools">
              <div className="compose-left">
                {mode !== 'compact' && button(Paperclip,'Attach file',() => upload.current.click())}
                {button(Camera,mode === 'compact' ? 'Capture region' : 'Choose screen or window',mode === 'compact' ? captureRegion : pickSources,{disabled:captureInFlight})}
                {button(audio.state === 'recording' ? Square : Mic,audio.state === 'recording' ? 'Stop recording' : 'Record microphone',recordToggle)}
                {mode !== 'compact' && <button type="button" className="model-chip" aria-expanded={contextOpen} onClick={() => setContextOpen(!contextOpen)}>Context<ChevronDown size={13}/></button>}
                {mode !== 'compact' && <button type="button" className="model-chip" onClick={() => setSettingsOpen(true)}>{model || providerLabel}<ChevronDown size={13}/></button>}
              </div>
              {generation !== null ? <button type="button" className="send" aria-label="Stop generation" onClick={() => api.stop(job.current.id).catch(f => report(f.message))}><Square size={15}/></button> :
                <button type="submit" className="send" title="Send (⌘↵ / Ctrl+Enter)" aria-label="Send prompt" disabled={!draft.trim() && !files.length}><ArrowUp size={19}/></button>}
            </div>
          </form>
          {mode !== 'compact' && <div className="compose-caption"><span>{temporary ? 'Temporary · history is off' : model ? 'Context is sent when you submit' : 'Configure a local or cloud model to get started'}</span><span>⌘ ↵ to send</span></div>}
        </div>
      </main>
    </div>

    {settingsOpen && <div className="sheet"><Settings api={api} settings={data.settings} hasKey={data.hasKey} devices={audio.devices} usage={data.usage} version={data.version} onSave={updateSettings} onClose={async () => {setSettingsOpen(false);const state=await api.state().catch(() => null);if (state) setData(previous => ({...previous,hasKey:state.hasKey}));}} onClear={clearHistory} report={report} logo={logo}/>{error && <div className="sheet-error" role="alert">{error}</div>}</div>}
    {sources && <div className="sheet"><section className="capture-sheet"><header className="sheet-head"><div><p className="eyebrow">SCREEN CONTEXT</p><h2>Choose what to capture</h2></div>{button(X,'Close capture picker',() => {setSources(null);void api.clearSources();})}</header>
      <div className="screen-options"><button onClick={() => {setSources(null);void api.clearSources();void captureRegion();}}><Camera size={17}/> Select a region</button></div>
      <div className="sources">{sources.map(source => <button key={source.id} onClick={async () => {try {attach(await api.selectSource(source.id),true);setSources(null);} catch (failure) {report(failure.message);}}}><img src={source.preview} alt=""/><span>{source.name}</span></button>)}</div>
      {!!captureHistory.length && <><p className="eyebrow recent">RECENT SCREENSHOTS</p><div className="sources">{captureHistory.map((file,index) => <button key={index} onClick={() => {attach(file);setSources(null);void api.clearSources();}}><img src={imageURL(file)} alt=""/><span>{file.name}</span></button>)}</div></>}
    </section></div>}
    {preview && <div className="sheet"><section className="preview-sheet"><header className="sheet-head"><h2>{preview.name}</h2>{button(X,'Close preview',() => setPreview(null))}</header>{isImage(preview) ? <><img src={imageURL(preview)} alt={preview.name}/>{data.canOCR && <div className="screen-options"><button disabled={reading} onClick={() => extractText(preview)}><FileText size={15}/>{reading ? 'Reading image…' : 'Extract text locally'}</button></div>}</> : <p><FileText size={18}/> {preview.type} · {Math.ceil(preview.data.length*.75/1024)} KB</p>}</section></div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
