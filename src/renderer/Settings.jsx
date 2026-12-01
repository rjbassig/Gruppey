import { useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import { defaults, shortcutActions } from '../shared/defaults.js';

const categories = ['General','Appearance','AI Providers','Shortcuts','Audio','Privacy','Usage','About'];
const shortcutLabels = {toggle:'Show or hide',focus:'Focus prompt',capture:'Capture region',record:'Toggle microphone',newChat:'New conversation'};
const number = event => Number(event.target.value);
export default function Settings({api,settings,hasKey,devices,usage,version,onSave,onClose,onClear,report,logo}) {
  const [tab,setTab] = useState('AI Providers');
  const [draft,setDraft] = useState(() => structuredClone(settings));
  const [models,setModels] = useState([]);
  const [key,setKey] = useState('');
  const [savedKey,setSavedKey] = useState(hasKey);
  const [busy,setBusy] = useState(false);
  const [connection,setConnection] = useState('');
  const [confirmClear,setConfirmClear] = useState(false);
  const change = (name,value) => setDraft({ ...draft,[name]:value });
  const input = (label,name,props = {}) => <label className="setting">{label}<input {...props} value={draft[name]} onChange={event => change(name,props.type === 'number' ? number(event) : event.target.value)}/></label>;
  const toggle = (label,name) => <label className="setting inline">{label}<input type="checkbox" checked={draft[name]} onChange={event => change(name,event.target.checked)}/></label>;
  async function discover() {
    setBusy(true); setConnection('');
    try { const result = await api.models({provider:draft.provider,port:draft.ollamaPort}); setModels(result); setConnection(`${result.length} ${result.length === 1 ? 'model' : 'models'} found`); }
    catch (error) { setConnection(error.message); }
    finally { setBusy(false); }
  }
  async function credential(value) {
    try {
      const result = await api.saveKey(value);
      setSavedKey(result.hasKey); setKey(''); setConnection('');
    } catch (error) { report(error.message); }
  }
  const selectedOpenAI = usage.filter(item => item.provider === 'openai' && item.model === draft.models.openai);
  const estimatedCost = selectedOpenAI.reduce((sum,item) => sum + (item.input*draft.inputUSD + item.output*draft.outputUSD)/1_000_000, 0);
  return <div className="settings-panel">
    <header className="sheet-head"><div><p className="eyebrow">PREFERENCES</p><h2>Settings</h2></div><button className="icon" aria-label="Close settings" onClick={onClose}><X size={17}/></button></header>
    <div className="settings-content"><nav aria-label="Settings categories">{categories.map(item => <button key={item} className={item === tab ? 'active' : ''} onClick={() => setTab(item)}>{item}</button>)}</nav>
    <section className="settings-form">
      {tab === 'General' && <>
        <label className="setting">Launch in<select value={draft.mode} onChange={e => change('mode',e.target.value)}><option value="compact">Compact</option><option value="expanded">Expanded</option><option value="full">Full application</option></select></label>
        {toggle('Start at login','startup')}
        {toggle('Keep overlay above other windows','alwaysOnTop')}
      </>}
      {tab === 'Appearance' && <>
        <label className="setting">Window opacity <span>{Math.round(draft.opacity*100)}%</span><input type="range" min=".55" max="1" step=".01" value={draft.opacity} onChange={e => change('opacity',number(e))}/></label>
        {toggle('Background blur on macOS','blur')}{toggle('Interface animations','animations')}
        {input('Conversation font size','font',{type:'number',min:12,max:21})}
        {input('Interface scale','scale',{type:'number',min:.8,max:1.25,step:.05})}
      </>}
      {tab === 'AI Providers' && <>
        <label className="setting">Provider<select value={draft.provider} onChange={e => {change('provider',e.target.value);setModels([]);setConnection('');}}><option value="ollama">Ollama · local</option><option value="openai">OpenAI · cloud</option></select></label>
        {draft.provider === 'openai' ? <>
          <label className="setting">OpenAI API key<div className="input-row"><input type="password" autoComplete="off" placeholder={savedKey ? 'Key saved securely' : 'Enter API key'} value={key} onChange={e => setKey(e.target.value)}/><button disabled={!key.trim()} onClick={() => credential(key)}>Save key</button>{savedKey && <button onClick={() => credential('')}>Remove</button>}</div></label>
          <p className="muted">OpenAI API usage is billed separately from ChatGPT subscriptions.</p>
        </> : <><p className="muted">Start Ollama on this computer and install the models you want to use.</p>{input('Ollama loopback port','ollamaPort',{type:'number',min:1024,max:65535})}</>}
        <label className="setting">Model<div className="input-row"><input list="available-models" placeholder="Model identifier" value={draft.models[draft.provider]} onChange={e => change('models',{...draft.models,[draft.provider]:e.target.value})}/><button onClick={discover} disabled={busy}><RefreshCw size={14}/> {busy ? 'Checking…' : 'Discover'}</button></div></label>
        <datalist id="available-models">{models.map(item => <option value={item} key={item}/>)}</datalist>
        {connection && <p className="muted" role="status">{connection}</p>}
        <label className="setting">Default system instructions<textarea rows="4" value={draft.system} onChange={e => change('system',e.target.value)}/></label>
        {input('Maximum messages in each request','contextTurns',{type:'number',min:2,max:24})}
        {input('Maximum output tokens per request','maxOutput',{type:'number',min:128,max:8192})}
      </>}
      {tab === 'Shortcuts' && <>
        <p className="muted">Use Electron accelerator notation, such as CommandOrControl+Shift+G. Clear a field to disable its shortcut.</p>
        {shortcutActions.map(item => <label className="setting" key={item}>{shortcutLabels[item]}<input value={draft.shortcuts[item]} onChange={e => change('shortcuts',{...draft.shortcuts,[item]:e.target.value})}/></label>)}
        <button onClick={() => change('shortcuts', {...defaults.shortcuts})}>Reset defaults</button>
      </>}
      {tab === 'Audio' && <>
        <label className="setting">Microphone<select value={draft.microphone} onChange={e => change('microphone',e.target.value)}><option value="">System default</option>{devices.map(item => <option key={item.deviceId} value={item.deviceId}>{item.label || 'Microphone'}</option>)}</select></label>
        <p className="muted">Additional devices appear after microphone permission is granted. Get everyone’s consent before recording a conversation.</p>
        {toggle('Prefer on-device live speech recognition','localSpeech')}
        {input('Speech recognition language','speechLanguage')}
        {input('OpenAI transcription model','transcriptionModel',{placeholder:'Enter a supported model identifier'})}
        {toggle('Read completed replies aloud','speak')}
      </>}
      {tab === 'Privacy' && <>
        {toggle('Save attachments with conversation history','keepAttachments')}
        {input('Keep conversations for this many days (0 keeps all)','retention',{type:'number',min:0,max:3650})}
        <p className="muted">Temporary chats stay in memory. Attachments in saved chats follow the setting above. Existing history is retained until deleted or expired. Recent conversation context is submitted only when you send a prompt.</p>
        <p className="muted">Use macOS System Settings or Windows Settings to manage screen and microphone access.</p>
        {confirmClear ? <div className="input-row"><button onClick={async () => {await onClear();setConfirmClear(false);}}>Delete all conversations</button><button onClick={() => setConfirmClear(false)}>Cancel</button></div> : <button onClick={() => setConfirmClear(true)}>Clear conversation history</button>}
      </>}
      {tab === 'Usage' && <>
        {input('Estimated daily OpenAI token budget (0 disables)','dailyTokens',{type:'number',min:0,max:10000000})}
        {input('OpenAI input price per million tokens (USD)','inputUSD',{type:'number',min:0,max:100000,step:.01})}
        {input('OpenAI output price per million tokens (USD)','outputUSD',{type:'number',min:0,max:100000,step:.01})}
        {(draft.inputUSD > 0 || draft.outputUSD > 0) && <p>Estimated recent cost for {draft.models.openai || 'the selected model'}: ${new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:4}).format(estimatedCost)}</p>}
        <p className="muted">Use the rates for your selected OpenAI model. The budget is a local preflight estimate. Your provider applies its own usage and billing rules.</p>
        <div className="usage-summary"><b>{usage.length}</b> recent requests <b>{usage.reduce((sum,item) => sum+item.input+item.output,0).toLocaleString()}</b> tokens</div>
        {usage.slice(0,20).map((item,index) => <div className="usage-line" key={index}><span>{item.model}</span><span>{item.input.toLocaleString()} in / {item.output.toLocaleString()} out</span></div>)}
      </>}
      {tab === 'About' && <div className="about"><img src={logo} alt=""/><h3>gruppey.</h3><p>In good company.</p><p className="muted">Version {version} · MIT</p></div>}
    </section></div>
    <footer className="sheet-footer"><button onClick={onClose}>Cancel</button><button className="primary" onClick={() => onSave(draft)}><Check size={16}/> Save changes</button></footer>
  </div>;
}
