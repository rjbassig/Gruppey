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
      {
        const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Recognition || !('processLocally' in Recognition.prototype) || !Recognition.available) {
          throw new Error('On-device speech is unavailable in this Electron build.');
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
          if (event.error !== 'aborted') error('On-device speech failed. Check the language pack.');
        };
        recognition.onend = () => {
          if (capture.current === session) capture.current = null;
          cleanup(session);
          if (!session.discard && finalText) updateText(finalText);
          setLive(''); setState('idle'); setLevel(0);
        };
        session.recognition = recognition;
        recognition.start();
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
  return {state,level,devices,live,start,stop};
}
