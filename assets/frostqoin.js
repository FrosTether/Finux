(() => {
  let ctx = null;
  const status = document.getElementById("audio-status");
  document.getElementById("play").addEventListener("click", async () => {
    if (ctx) await ctx.close();
    ctx = new AudioContext();
    const left = ctx.createOscillator();
    const right = ctx.createOscillator();
    const merger = ctx.createChannelMerger(2);
    const gain = ctx.createGain();
    left.frequency.value = 741;
    right.frequency.value = 741 + 7.83;
    gain.gain.value = 0.04;
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 1);
    merger.connect(gain).connect(ctx.destination);
    left.start();
    right.start();
    status.textContent = "Playing a local 741 Hz illustration with a 7.83 Hz offset. Not a block.";
  });
  document.getElementById("stop").addEventListener("click", async () => {
    if (ctx) await ctx.close();
    ctx = null;
    status.textContent = "Audio off.";
  });
})();
