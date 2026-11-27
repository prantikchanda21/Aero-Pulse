import {useEffect,useRef,useState} from 'react';
import {Sparkles,Send} from 'lucide-react';
import {sanitize} from '../utils/security';

const prompts=['Is it safe outside?','Compare my routes','Best time to exercise?','Explain pollutants'];
export default function AirAssistant({context,answers}:{context:string;answers:string[]}) {
  const [message,setMessage]=useState('');
  const [reply,setReply]=useState('Ask about your current air quality, route, or outdoor activity.');
  const [busy,setBusy]=useState(false);
  const [enhance,setEnhance]=useState(false);
  const [notice,setNotice]=useState('');
  const controller=useRef<AbortController>();
  useEffect(()=>{controller.current?.abort();controller.current=undefined;setBusy(false);setNotice('');setReply('Context updated. Ask about your current conditions.');return ()=>controller.current?.abort();},[context]);
  async function ask(raw:string,index?:number) {
    const text=sanitize(raw,300);if(!text||busy)return;
    const q=text.toLowerCase();
    setReply(answers[index??(/route|commute|walk|cycl/.test(q)?1:/time|forecast|exercise|run/.test(q)?2:/pollut|pm2|no2/.test(q)?3:0)]??'No estimate available.');
    setMessage('');setNotice('');if(!enhance)return;
    setBusy(true);const c=new AbortController();controller.current=c;
    const timer=setTimeout(()=>c.abort(),5000);
    try {
      const r=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},signal:c.signal,body:JSON.stringify({question:text,context})});
      if(!r.ok)throw Error('Unavailable');
      const j=await r.json();const value=sanitize(j.answer,1500);
      if(!value)throw Error('Invalid response');
      if(!c.signal.aborted&&controller.current===c)setReply(value+' (Gemini-enhanced; verify advice.)');
    }catch{if(controller.current===c)setNotice('Enhancement unavailable; local answer retained.');}
    finally{clearTimeout(timer);if(controller.current===c)setBusy(false);}
  }
  return <section className="panel"><div className="eyebrow"><Sparkles size={15}/> AIR ASSISTANT</div><h2>Ask AeroPulse</h2><div className="assistant-answer" aria-live="polite" aria-busy={busy}>{reply}</div><div className="chips">{prompts.map((p,i)=><button key={p} disabled={busy} onClick={()=>void ask(p,i)}>{p}</button>)}</div><form className="inline" onSubmit={e=>{e.preventDefault();void ask(message);}}><input aria-label="Ask assistant" placeholder="Ask about your air…" maxLength={300} value={message} onChange={e=>setMessage(e.target.value)}/><button aria-label="Send" disabled={busy||!message.trim()} type="submit"><Send size={17}/></button></form><label><input type="checkbox" checked={enhance} disabled={busy} onChange={e=>setEnhance(e.target.checked)}/> Use Gemini enhancement</label><small>Optional: sends your question and dashboard estimates, including selected health profile, to Google via the server. Local answers work without AI.</small><small role="status">{notice}</small></section>;
}
