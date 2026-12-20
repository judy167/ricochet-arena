// Contestants live in separate disposable workers. Only the referee calls game.step.
function runner(code, label) {
  const src = `'use strict';
 const __brain=(()=>{\n${code}\n;return decide})();
 const __memory={};
 self.onmessage=({data:{s,seq}})=>{
  try{const a=__brain(s,__memory);
   if(!a||![a.dx,a.dy,a.angle].every(Number.isFinite)||![true,false,0,1].includes(a.fire))throw Error(${JSON.stringify(T("runnerBad"))});
   self.postMessage({seq,dx:a.dx,dy:a.dy,angle:a.angle,fire:!!a.fire,mastery:a.mastery,ult:!!a.ult});
  }catch(e){self.postMessage({seq,error:String(e).slice(0,200)})}
 };`;
  const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  const unavailable = T("runnerNoWorker");
  let w;
  try {
    w = new Worker(url);
  } catch {
    URL.revokeObjectURL(url);
    throw Error(label + " · " + unavailable);
  }
  let seq = 0,
    waiting = null,
    failed = "";
  function fail(msg) {
    failed = label + " · " + msg;
    w.terminate();
    if (waiting) {
      clearTimeout(waiting.id);
      waiting.reject(Error(failed));
      waiting = null;
    }
  }
  w.onerror = (e) => {
    e.preventDefault();
    if (!e.message) return fail(unavailable);
    const line = Number.isFinite(e.lineno) && e.lineno > 0 ? " L" + Math.max(1, e.lineno - 2) : "";
    fail(T("runnerError") + line + ": " + e.message);
  };
  w.onmessage = ({ data: d }) => {
    if (!waiting || d?.seq !== seq) return;
    if (d.error) return fail(String(d.error).slice(0, 200));
    clearTimeout(waiting.id);
    waiting.resolve(action(d));
    waiting = null;
  };
  return {
    ask(s) {
      return new Promise((resolve, reject) => {
        if (failed) return reject(Error(failed));
        const id = setTimeout(() => fail(T("runnerTimeout")), seq ? 600 : 1800);
        waiting = { resolve, reject, id };
        w.postMessage({ s, seq: ++seq });
      });
    },
    close() {
      fail(T("runnerStopped"));
      URL.revokeObjectURL(url);
    },
  };
}
