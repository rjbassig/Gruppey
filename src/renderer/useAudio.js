import { useEffect, useRef, useState } from 'react';

export function useAudio(api, settings, updateText, error) {
  const [state,setState] = useState('idle');
  const [level,setLevel] = useState(0);
  const [devices,setDevices] = useState([]);
  const [live,setLive] = useState('');
  const capture = useRef(null);
  const starting = useRef(false);

  function cleanup(session) {
    cancelAnimationFrame(session.frame);
    session.stream.getTracks().forEach(track => track.stop());
    void session.context.close().catch(() => {});
  }
  useEffect(() => () => {
    if (capture.current) {
      const session = capture.current;
      capture.current = null;
      session.discard = true;
      session.recognition?.abort();
      cleanup(session);
    }
  }, []);

  async function start() {
    if (capture.current || starting.current) return;
    if (!settings.localSpeech && !settings.transcriptionModel) {
      error('Choose an OpenAI transcription model or enable on-device speech in Settings.');
      return;
    }
    starting.current = true;
    let stream, context;
    try {
      if (!await api.audio()) throw new Error('Microphone access was denied. Enable it in system settings.');
      stream = await navigator.mediaDevices.getUserMedia({audio:settings.microphone ? {deviceId:{exact:settings.microphone}} : true});
      const inputs = await navigator.mediaDevices.enumerateDevices();
      setDevices(inputs.filter(item => item.kind === 'audioinput'));
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const session = {stream, context, parts:[], bytes:0, discard:false};
      const meter = new Uint8Array(analyser.fftSize);
      function measure() {
        analyser.getByteTimeDomainData(meter);
        const rms = Math.sqrt(meter.reduce((sum,value) => sum + ((value-128)/128)**2,0)/meter.length);
        setLevel(Math.min(1,rms*5));
        session.frame = requestAnimationFrame(measure);
      }
      if (settings.localSpeech) {
        const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Recognition || !('processLocally' in Recognition.prototype) || !Recognition.available) {
          throw new Error('On-device speech is unavailable in this Electron build. Configure OpenAI transcription.');
        }
        const lang = settings.speechLanguage;
        const status = await Recognition.available({langs:[lang],processLocally:true});
        if (['downloadable','downloading'].includes(status)) await Recognition.install({langs:[lang]});
        const recognition = new Recognition();
        recognition.processLocally = true;
        recognition.lang = lang;
        recognition.continuous = true;
        recognition.interimResults = true;
        let finalText = '';
        recognition.onresult = event => {
          finalText = [...event.results].filter(item => item.isFinal).map(item => item[0].transcript).join(' ');
          setLive([...event.results].map(item => item[0].transcript).join(' '));
        };
        recognition.onerror = event => {
          if (event.error !== 'aborted') error('On-device speech failed. Check the language pack or use OpenAI transcription.');
        };
        recognition.onend = () => {
          if (capture.current === session) capture.current = null;
          cleanup(session);
          if (!session.discard && finalText) updateText(finalText);
          setLive(''); setState('idle'); setLevel(0);
        };
        session.recognition = recognition;
        recognition.start();
      } else {
        const mime = ['audio/webm','audio/ogg','audio/mp4'].find(value => MediaRecorder.isTypeSupported(value));
        if (!mime) throw new Error('This system has no supported microphone recording format.');
        const recorder = new MediaRecorder(stream,{mimeType:mime});
        session.recorder = recorder;
        recorder.ondataavailable = event => {
          session.bytes += event.data.size;
          if (session.bytes <= 18_000_000) session.parts.push(event.data);
          else { session.discard = true; if (recorder.state !== 'inactive') recorder.stop(); }
        };
        recorder.onerror = () => {
          session.discard = true;
          if (recorder.state !== 'inactive') recorder.stop();
          error('Microphone recording failed. Check the selected device.');
        };
        recorder.onstop = () => {
          cleanup(session);
          if (session.discard && session.bytes > 18_000_000) error('The recording exceeded the size limit.');
          setState(session.discard ? 'idle' : 'review'); setLevel(0);
          if (session.discard) capture.current = null;
        };
        recorder.start(300);
      }
      capture.current = session;
      measure(); setState('recording');
    } catch (failure) {
      stream?.getTracks().forEach(track => track.stop());
      if (context) void context.close().catch(() => {});
      error(failure.name === 'NotAllowedError' ? 'Allow microphone access in system settings.' : failure.message);
    } finally { starting.current = false; }
  }

  function stop(discard = false) {
    const session = capture.current;
    if (!session) return;
    session.discard = discard;
    if (session.recognition) discard ? session.recognition.abort() : session.recognition.stop();
    else if (session.recorder.state !== 'inactive') session.recorder.stop();
    else if (discard) { capture.current = null; setState('idle'); }
  }
  async function send() {
    const session = capture.current;
    if (!session?.parts.length) { stop(true); return; }
    setState('transcribing');
    try {
      const blob = new Blob(session.parts,{type:session.recorder.mimeType});
      const text = await api.transcribe({data:new Uint8Array(await blob.arrayBuffer()),mime:blob.type.split(';')[0]});
      updateText(text);
      capture.current = null;
      setState('idle');
    } catch (failure) { error(failure.message); setState('review'); }
  }
  return {state,level,devices,live,start,stop,send};
}
