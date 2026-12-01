import { useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import { defaults, shortcutActions } from '../shared/defaults.js';

const categories = ['General','Appearance','Accounts','Shortcuts','Audio','Privacy','About'];
const shortcutLabels = {toggle:'Show or hide',focus:'Focus prompt',capture:'Capture region',record:'Toggle microphone',newChat:'New conversation'};
const number = event => Number(event.target.value);
export default function Settings({api,settings,hasKey,devices,usage,version,onSave,onClose,onClear,report,logo}) {
  const [tab,setTab] = useState('Accounts');
  const [draft,setDraft] = useState(() => structuredClone(settings));
  const [confirmClear,setConfirmClear] = useState(false);
  const change = (name,value) => setDraft({ ...draft,[name]:value });
  const input = (label,name,props = {}) => <label className="setting">{label}<input {...props} value={draft[name]} onChange={event => change(name,props.type === 'number' ? number(event) : event.target.value)}/></label>;
  const toggle = (label,name) => <label className="setting inline">{label}<input type="checkbox" checked={draft[name]} onChange={event => change(name,event.target.checked)}/></label>;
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
      {tab === 'Accounts' && <>
        {['ChatGPT','Claude'].map(provider => <section key={provider}><h3>{provider}</h3>
          <p>Consumer chat connection unavailable. History and memory stay with {provider}.</p>
          <button onClick={() => api.accountSettings(provider).catch(error => report(error.message))}>Open {provider} settings ↗</button></section>)}
      </>}
      {tab === 'Shortcuts' && <>
        <p className="muted">Use Electron accelerator notation, such as CommandOrControl+Shift+G. Clear a field to disable its shortcut.</p>
        {shortcutActions.map(item => <label className="setting" key={item}>{shortcutLabels[item]}<input value={draft.shortcuts[item]} onChange={e => change('shortcuts',{...draft.shortcuts,[item]:e.target.value})}/></label>)}
        <button onClick={() => change('shortcuts', {...defaults.shortcuts})}>Reset defaults</button>
      </>}
      {tab === 'Audio' && <>
        <label className="setting">Microphone<select value={draft.microphone} onChange={e => change('microphone',e.target.value)}><option value="">System default</option>{devices.map(item => <option key={item.deviceId} value={item.deviceId}>{item.label || 'Microphone'}</option>)}</select></label>
        <p className="muted">Additional devices appear after microphone permission is granted. Get everyone’s consent before recording a conversation.</p>
        {input('Speech recognition language','speechLanguage')}
      </>}
      {tab === 'Privacy' && <>
        {toggle('Save attachments with conversation history','keepAttachments')}
        {input('Keep conversations for this many days (0 keeps all)','retention',{type:'number',min:0,max:3650})}
        <p className="muted">Temporary chats stay in memory. Attachments in saved chats follow the setting above. Existing history is retained until deleted or expired. Recent conversation context is submitted only when you send a prompt.</p>
        <p className="muted">Use macOS System Settings or Windows Settings to manage screen and microphone access.</p>
        {confirmClear ? <div className="input-row"><button onClick={async () => {await onClear();setConfirmClear(false);}}>Delete all conversations</button><button onClick={() => setConfirmClear(false)}>Cancel</button></div> : <button onClick={() => setConfirmClear(true)}>Clear conversation history</button>}
      </>}
      {tab === 'About' && <div className="about"><img src={logo} alt=""/><h3>gruppey.</h3><p>In good company.</p><p className="muted">Version {version} · MIT</p></div>}
    </section></div>
    <footer className="sheet-footer"><button onClick={onClose}>Cancel</button><button className="primary" onClick={() => onSave(draft)}><Check size={16}/> Save changes</button></footer>
  </div>;
}
