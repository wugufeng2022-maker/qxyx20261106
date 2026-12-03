// Small original Web Audio foley, routed through the existing nature-audio switch.
// Every transient owns and disconnects its nodes. No samples, service or credits.
export function createModeAudio(context){
 const bus=context.createGain();bus.gain.value=0;bus.connect(context.destination);
 const weatherBus=context.createGain();weatherBus.gain.value=0;weatherBus.connect(bus);
 const noise=context.createBuffer(1,context.sampleRate*4,context.sampleRate),data=noise.getChannelData(0);let random=941;
 for(let i=0;i<data.length;i++){random=(Math.imul(random,1664525)+1013904223)>>>0;data[i]=random/2147483648-1;}
 const wind=context.createBufferSource();wind.buffer=noise;wind.loop=true;const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=650;wind.connect(filter).connect(weatherBus);wind.start();
 let nextDetail=0,active=false;
 function tone(freq,length,volume,delay=0,type='sine',fall=1){const t=context.currentTime+delay,o=context.createOscillator(),g=context.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,freq*fall),t+length);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+length);o.connect(g).connect(bus);o.start(t);o.stop(t+length+.04);o.onended=()=>{o.disconnect();g.disconnect();};}
 function rustle(freq,length,volume,delay=0){const t=context.currentTime+delay,o=context.createBufferSource(),f=context.createBiquadFilter(),g=context.createGain();o.buffer=noise;f.type='bandpass';f.frequency.value=freq;f.Q.value=1.2;g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+length);o.connect(f).connect(g).connect(bus);o.start(t);o.stop(t+length+.02);o.onended=()=>{o.disconnect();f.disconnect();g.disconnect();};}
 function bell(volume=.045,delay=0){for(const [ratio,gain,duration] of [[1,1,2.1],[2.76,.40,1.4],[5.4,.14,.45]])tone(1280*ratio,duration,volume*gain,delay);}
 function cue(name){if(!active)return;switch(name){
  case 'wood':tone(135,.12,.021,0,'sine',.65);rustle(700,.055,.023);break;
  case 'jar':tone(470,.18,.017);rustle(270,.22,.04);break;
  case 'chain':for(let i=0;i<4;i++)rustle(1800,.13,.035,i*.12);break;
  case 'oldBell':tone(760,.085,.026,0,'triangle',.84);rustle(2400,.06,.025,.06);tone(840,.045,.015,.18);break;
  case 'brass':bell();break;case 'doubleBell':bell(.025);bell(.025,.34);break;case 'softBell':bell(.014);break;
  case 'count':tone(680,.13,.025);break;
  case 'tip':rustle(460,.18,.06);tone(160,.18,.03);break;
  case 'shutter':rustle(2600,.045,.10);rustle(1700,.06,.05,.075);break;
  case 'laugh':for(let i=0;i<4;i++){tone(210+i%2*22,.12,.014,i*.19,'triangle',.85);tone(315+i%2*25,.13,.010,.08+i*.18,'sine',.82);rustle(740,.12,.012,i*.19);}break;
 }}
 return {cue,silence(){active=false;bus.gain.setTargetAtTime(0,context.currentTime,.08);},update(on,weather,gaze,water=false){active=on;const t=context.currentTime;bus.gain.setTargetAtTime(on?1:0,t,.2);weatherBus.gain.setTargetAtTime((weather==='breeze'?.034:weather==='mist'?.027:weather==='blue'?.016:weather==='night'?.012:water?.025:0)*(1+gaze*.18),t,1.4);filter.frequency.setTargetAtTime(weather==='mist'?1300:weather==='night'?420:750,t,1);if(!on||t<nextDetail)return;nextDetail=t+(weather==='night'?6:9);if(weather==='mist'){tone(1800,.14,.008,0,'sine',1.6);tone(2400,.09,.005,.6,'sine',1.3);}if(weather==='night'||weather==='blue')for(let i=0;i<3;i++)tone(3400,.08,.006,i*.14);}};
}
