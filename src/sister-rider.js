import * as THREE from 'three';
import {createRider} from './rider.js';
import {centerAt,heightAt,tangentAt,slopeAt} from './route.js';
import {smooth01} from './game-mode.js';
const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.8,...extra});
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
function oval(parent,name,material,pos,scale){const o=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),material);o.name=name;o.position.set(...pos);o.scale.set(...scale);parent.add(o);o.castShadow=true;return o;}
function tube(parent,points,r,material){const o=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>v(...p))),16,r,6,false),material);parent.add(o);return o;}
export function makeClothBag(){
 const bag=new THREE.Group();bag.name='裹着毛巾的家乡玻璃罐 · 布袋';const linen=mat('#d3bc8f'),towel=mat('#eee2c5'),glass=mat('#b3ac74',{roughness:.22,metalness:.1});
 oval(bag,'布袋',linen,[0,0,0],[.16,.20,.13]);oval(bag,'毛巾包角',towel,[.02,.14,0],[.11,.10,.10]);oval(bag,'糖桂花罐',glass,[.015,.19,0],[.072,.055,.072]);
 for(const z of [-.09,.09])tube(bag,[[-.1,.15,z],[-.1,.32,z],[.1,.32,z],[.1,.15,z]],.012,linen);
 return bag;
}
export function createSisterRider(scene,sourceBike){
 const root=new THREE.Group();root.name='妹妹 · 校园二手单车';scene.add(root);root.visible=false;
 const bike=sourceBike.clone(true);bike.scale.multiplyScalar(.90);root.add(bike);
 const materials=new Map();bike.traverse(o=>{if(o.isMesh){if(!materials.has(o.material))materials.set(o.material,o.material.clone());o.material=materials.get(o.material);o.castShadow=true;if(o.material.name.includes('Enamel'))o.material.color.set('#9caeab');}});
 // Rider and cycle scale together, keeping saddle, pedals and grips aligned.
 const basket=bike.getObjectByName('Steering__Honey_wicker');if(basket){basket.rotateZ(.06);}
 const rig=createRider(bike,{style:'sister'});rig.setBackpack(false);
 const steering=bike.getObjectByName('Steering');
 const props=new THREE.Group();props.position.set(.315,-.015,0);props.rotation.x=.09;steering.add(props);
 for(const z of [-.11,.11]){
  const bottle=new THREE.Group();bottle.name='冰汽水';bottle.position.set(-.03,.02,z);props.add(bottle);
  oval(bottle,'汽水玻璃',mat('#95b7a2',{roughness:.24,metalness:.1}),[0,.08,0],[.046,.14,.046]);oval(bottle,'银色瓶盖',mat('#dad9c7'),[0,.22,0],[.025,.014,.025]);
 }
 const plastic=new THREE.Group();plastic.name='随风晃动的塑料袋';plastic.position.set(-.125,-.02,.25);steering.add(plastic);const plasticMat=mat('#dce6d9',{transparent:true,opacity:.58,side:THREE.DoubleSide});oval(plastic,'袋身',plasticMat,[0,-.1,0],[.09,.16,.065]);tube(plastic,[[-.04,0,0],[-.03,.13,0],[.03,.13,0],[.04,0,0]],.008,plasticMat);
 const bag=makeClothBag();props.add(bag);bag.position.set(.07,.06,0);bag.scale.setScalar(.65);
 const bellMat=mat('#786452',{roughness:.95}),bell=oval(steering,'旧铃与黄铜新铃',bellMat,[-.115,.26,.18],[.046,.03,.046]);
 const wheels=['Wheel_Rear','Wheel_Front'].map(n=>bike.getObjectByName(n)),crank=bike.getObjectByName('Crank'),pedals=['Pedal_Left','Pedal_Right'].map(n=>bike.getObjectByName(n));
 let angle=0,previous=16998,posed=false;
 return {root,bike,rig,bag,update(story,state,time,dt){
  root.visible=state.started&&story.phase!=='distant';if(!root.visible)return;
  const moving=Math.abs(story.speed)>.15,at=story.s,ds=Math.abs(at-previous);previous=at;if(!state.paused)angle-=Math.min(ds,2)/.365*.43;
  const exchange=story.phase==='exchange',arrived=['arrival','photo'].includes(story.phase),tip=arrived?smooth01((story.time-10.1)/.7):0;
  const wobble=moving?Math.sin(time*1.7)*.008*(story.phase==='approaching'?1.15:1):0;
  // Every phase uses the same continuous path; transitions never override its lane.
  root.position.set(centerAt(at)+story.lane,heightAt(at)+.025,-at+(arrived?smooth01(story.time/2.4)*.9:0));
  const roadHeading=Math.atan2(1,tangentAt(at))+(story.speed<-.1?Math.PI:0),heading=arrived?THREE.MathUtils.lerp(roadHeading,3.9,smooth01(story.time/2.4)):roadHeading;
  if(!posed){root.rotation.y=heading;posed=true;}else if(!state.paused)root.rotation.y=THREE.MathUtils.damp(root.rotation.y,heading,3,dt);
  bike.rotation.set(wobble+tip*.23,0,Math.atan(slopeAt(at)));
  for(const w of wheels)w.rotation.z=angle/.43;crank.rotation.z=angle;for(const p of pedals)p.rotation.z=-angle;
  const effort=moving?smooth01((slopeAt(at)-.006)/.018):0;
  rig.update(angle,wobble,time,Math.abs(story.speed),arrived?1:0,0,0,arrived?.2:Math.abs(state.distance-at)<3?.4:0,{gaze:exchange?1:0,stand:effort*.3,look:arrived?.2:exchange?1:0,steady:tip,protectBag:tip,laugh:tip});rig.setBackpack(false);
  // The familiar stand-up pose is kept on the same rig, with a small body roll.
  rig.root.rotation.x=moving?effort*Math.sin(angle)*.016:-tip*.11;
  plastic.rotation.x=Math.sin(time*2.4)*(.04+story.speed*.016);
  bag.visible=story.bag==='basket';bag.rotation.z=Math.sin(time*2.8)*.035*(moving?1:.1);
  bellMat.color.set(story.bell==='brass'?'#d6b14e':'#786452');bellMat.metalness=story.bell==='brass'?.7:.03;bellMat.roughness=story.bell==='brass'?.25:.95;
  if(exchange&&story.time>9&&story.time<11)steering.rotation.y=Math.sin(story.time*5)*.08;else steering.rotation.y=wobble;
 }};
}
export function brotherGesture(story,gaze){
 const exchange=story.phase==='exchange',t=story.time,arrival=['arrival','photo'].includes(story.phase);
 return {guard:story.guard,gaze,giveSide:story.side??-1,look:exchange?-(story.side??-1):arrival?.2:0,give:exchange?smooth01((t-1.3)/1.2)*(1-smooth01((t-4)/1.2)):0,crouch:exchange?smooth01((t-4)/1.4)*(1-smooth01((t-7.5)/1.2)):0,steady:arrival?smooth01((t-10.1)/.7):0,laugh:arrival?smooth01((t-10.1)/.7):0};
}
