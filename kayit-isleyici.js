/* Mikrofonun ham sesini parça parça sayfaya yollar. */
class Kayitci extends AudioWorkletProcessor {
  process(girdi) {
    const k = girdi[0] && girdi[0][0];
    if (k && k.length) this.port.postMessage(k.slice(0));
    return true;
  }
}
registerProcessor('kayitci', Kayitci);
