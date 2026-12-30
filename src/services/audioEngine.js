/**
 * ============================================================================
 * Web Audio API 音效與環境白噪音合成引擎（完全不依賴外部音檔）
 * 包含：
 * - 環境白噪音：下雨聲 (rain)、電視白噪音 (tv)、咖啡廳環境音 (cafe)
 * - 互動音效：貓咪「喵～」/ 輕柔呼嚕聲、VHS 插帶機械聲、檯燈開關聲、番茄鐘完成鈴聲
 * ============================================================================
 */

class CozyAudioEngine {
  constructor() {
    this.ctx = null;
    this.channels = {
      rain: { active: false, volume: 0.45, nodes: null },
      tv: { active: false, volume: 0.28, nodes: null },
      cafe: { active: false, volume: 0.4, nodes: null },
    };
    this.catSoundToggle = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * 產生循環雜訊緩衝（white / pink / brown）
   */
  createNoiseBuffer(type = 'white', durationSec = 3) {
    const ctx = this.ensureContext();
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } else if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    } else {
      // brown noise
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      }
    }
    return buffer;
  }

  /**
   * 切換單一白噪音頻道開關
   */
  toggleAmbient(channelName, forceState = null) {
    const ch = this.channels[channelName];
    if (!ch) return false;
    const nextState = forceState !== null ? forceState : !ch.active;
    if (nextState === ch.active) return ch.active;

    if (nextState) {
      this._startChannel(channelName);
    } else {
      this._stopChannel(channelName);
    }
    return ch.active;
  }

  /**
   * 調整單一白噪音頻道音量 (0 ~ 1)
   */
  setAmbientVolume(channelName, volume) {
    const ch = this.channels[channelName];
    if (!ch) return;
    ch.volume = Math.max(0, Math.min(1, Number(volume)));
    if (ch.active && ch.nodes?.masterGain && this.ctx) {
      const scaled = this._scaleVolume(channelName, ch.volume);
      ch.nodes.masterGain.gain.setTargetAtTime(scaled, this.ctx.currentTime, 0.08);
    }
  }

  stopAllAmbient() {
    Object.keys(this.channels).forEach((name) => this._stopChannel(name));
  }

  _scaleVolume(channelName, rawVol) {
    // 讓不同環境音在 50% 滑桿時音量聽感柔和平衡
    const maxGains = { rain: 0.34, tv: 0.14, cafe: 0.38 };
    return rawVol * (maxGains[channelName] ?? 0.25);
  }

  _startChannel(channelName) {
    const ctx = this.ensureContext();
    const ch = this.channels[channelName];
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(
      this._scaleVolume(channelName, ch.volume),
      ctx.currentTime + 0.45
    );
    masterGain.connect(ctx.destination);

    const sources = [];
    const timers = [];

    if (channelName === 'rain') {
      // 柔和粉紅噪音模擬窗外細雨
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer('pink', 4);
      src.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 1150;
      bandpass.Q.value = 0.55;

      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 320;
      lowShelf.gain.value = 4;

      // 微微的雨勢起伏 LFO
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain);
      lfoGain.connect(bandpass.frequency);

      src.connect(bandpass);
      bandpass.connect(lowShelf);
      lowShelf.connect(masterGain);

      src.start();
      lfo.start();
      sources.push(src, lfo);
    } else if (channelName === 'tv') {
      // 復古 CRT 電視沙沙白噪音 + 極輕微暖機低頻嗡聲
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer('white', 3);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2400;
      filter.Q.value = 0.9;

      const humOsc = ctx.createOscillator();
      humOsc.type = 'sine';
      humOsc.frequency.value = 120;
      const humGain = ctx.createGain();
      humGain.gain.value = 0.14;

      src.connect(filter);
      filter.connect(masterGain);
      humOsc.connect(humGain);
      humGain.connect(masterGain);

      src.start();
      humOsc.start();
      sources.push(src, humOsc);
    } else if (channelName === 'cafe') {
      // 咖啡廳溫暖室內低頻底噪 + 輕柔人聲語調濾波起伏 + 偶爾極輕微杯碟清脆聲
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer('brown', 4);
      src.loop = true;

      const warmLow = ctx.createBiquadFilter();
      warmLow.type = 'lowpass';
      warmLow.frequency.value = 620;

      const murmurSrc = ctx.createBufferSource();
      murmurSrc.buffer = this.createNoiseBuffer('pink', 4);
      murmurSrc.loop = true;

      const murmurBand = ctx.createBiquadFilter();
      murmurBand.type = 'bandpass';
      murmurBand.frequency.value = 520;
      murmurBand.Q.value = 2.2;

      const murmurGain = ctx.createGain();
      murmurGain.gain.value = 0.35;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.25;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(murmurBand.frequency);

      src.connect(warmLow);
      warmLow.connect(masterGain);

      murmurSrc.connect(murmurBand);
      murmurBand.connect(murmurGain);
      murmurGain.connect(masterGain);

      src.start();
      murmurSrc.start();
      lfo.start();
      sources.push(src, murmurSrc, lfo);

      // 偶爾輕微的瓷杯碰撞環境音點綴
      const clinkTimer = window.setInterval(() => {
        if (!ch.active || !this.ctx || Math.random() > 0.42) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1950 + Math.random() * 550, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.025, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.18);
      }, 4200);
      timers.push(clinkTimer);
    }

    ch.active = true;
    ch.nodes = { masterGain, sources, timers };
  }

  _stopChannel(channelName) {
    const ch = this.channels[channelName];
    if (!ch || !ch.active || !ch.nodes) return;
    const { masterGain, sources, timers } = ch.nodes;
    timers.forEach((id) => window.clearInterval(id));

    if (this.ctx) {
      const now = this.ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
      window.setTimeout(() => {
        sources.forEach((s) => {
          try {
            s.stop();
          } catch {
            // already stopped
          }
        });
        masterGain.disconnect();
      }, 260);
    }
    ch.active = false;
    ch.nodes = null;
  }

  // --------------------------------------------------------------------------
  // 互動彩蛋與介面回饋音效
  // --------------------------------------------------------------------------

  /**
   * 點擊小貓：交替發出可愛「喵～」或輕柔呼嚕聲
   * @returns {'meow' | 'purr'}
   */
  playCatSound() {
    this.catSoundToggle = !this.catSoundToggle;
    if (this.catSoundToggle) {
      this._playMeow();
      return 'meow';
    }
    this._playPurr();
    return 'purr';
  }

  _playMeow() {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    subOsc.type = 'sine';

    // 可愛上揚再微降的貓叫音高曲線
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(610, now + 0.44);

    subOsc.frequency.setValueAtTime(260, now);
    subOsc.frequency.exponentialRampToValueAtTime(430, now + 0.14);
    subOsc.frequency.exponentialRampToValueAtTime(305, now + 0.44);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.linearRampToValueAtTime(1550, now + 0.16);
    filter.frequency.linearRampToValueAtTime(880, now + 0.45);
    filter.Q.value = 1.8;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    osc.connect(filter);
    subOsc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    subOsc.start(now);
    osc.stop(now + 0.5);
    subOsc.stop(now + 0.5);
  }

  _playPurr() {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const carrier = ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(34, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);

    // 呼吸調變讓呼嚕聲有節奏起伏
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 24;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.06;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.18);
    gain.gain.setValueAtTime(0.12, now + 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    carrier.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    carrier.start(now);
    lfo.start(now);
    carrier.stop(now + 1.1);
    lfo.stop(now + 1.1);
  }

  /**
   * 錄影帶插入卡槽的復古機械卡嗒聲
   */
  playVhsInsert() {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    // 兩段短促低沉機械聲模擬入帶卡扣
    [0, 0.18].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 150 : 220, now + offset);
      osc.frequency.exponentialRampToValueAtTime(68, now + offset + 0.09);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.16, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.12);
    });
  }

  /**
   * 檯燈清脆開關聲
   */
  playLampSwitch() {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * 番茄鐘完成時的柔和木琴提示音
   */
  playCompleteChime() {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  }
}

export const audioEngine = new CozyAudioEngine();
