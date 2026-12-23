import * as THREE from 'three';
import { getCharacterById } from '../shared/characters.ts';
import { createNameTagTexture } from './textures.ts';

export interface ArticulatedCharacter {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  nameSprite: THREE.Sprite;
  speakRing: THREE.Mesh;
  flashlightCone: THREE.Mesh;
  animTime: number;
  lastSpeaking: boolean;
  name: string;
  dispose: () => void;
}

// Builds a rich multi-part (14+ sub-meshes) articulated 3D character from the 24-character catalog
export function buildArticulatedCharacter(
  characterId: number,
  displayName: string,
  enableShadows: boolean,
): ArticulatedCharacter {
  const def = getCharacterById(characterId);
  const disposables: Array<{ dispose: () => void }> = [];
  const matCache = new Map<string, THREE.Material>();

  const getMat = (color: string, roughness = 0.72, metalness = 0.05) => {
    const key = `${color}_${roughness}_${metalness}`;
    let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      matCache.set(key, m);
      disposables.push(m);
    }
    return m;
  };

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.set(def.buildScale, def.heightScale, def.buildScale);
  root.add(body);

  const skinMat = getMat(def.skinColor, 0.58, 0.0);
  const hairMat = getMat(def.hairColor, 0.85, 0.02);
  const shirtMat = getMat(def.shirtColor, def.roughness ?? 0.78, 0.04);
  const pantsMat = getMat(def.pantsColor, 0.86, 0.02);
  const shoeMat = getMat(def.shoeColor, 0.45, 0.12);
  const accentMat = getMat(def.accentColor, 0.5, 0.25);

  const makeBox = (w: number, h: number, d: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.castShadow = enableShadows;
    m.receiveShadow = true;
    return m;
  };

  // Contact shadow disc under feet
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  disposables.push(shadowMat);
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.36, 18)),
    shadowMat,
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // Subtle voice speaking ring at feet
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(ringMat);
  const speakRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.42, 0.5, 24)),
    ringMat,
  );
  speakRing.rotation.x = -Math.PI / 2;
  speakRing.position.y = 0.025;
  speakRing.visible = false;
  root.add(speakRing);

  // LEGS (pivoted at hip y = 0.78)
  const buildLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.115, 0.78, 0);

    const thigh = makeBox(0.165, 0.36, 0.17, pantsMat);
    thigh.position.y = -0.18;
    legGroup.add(thigh);

    const shin = makeBox(0.145, 0.33, 0.155, pantsMat);
    shin.position.y = -0.51;
    legGroup.add(shin);

    // Shoe
    const shoe = makeBox(0.155, 0.1, 0.25, shoeMat);
    shoe.position.set(0, -0.73, 0.04);
    legGroup.add(shoe);

    // Sole accent
    const sole = makeBox(0.16, 0.025, 0.255, getMat('#d6d0c0', 0.8, 0.0));
    sole.position.set(0, -0.77, 0.04);
    legGroup.add(sole);

    return legGroup;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  body.add(leftLeg, rightLeg);

  // PELVIS
  const pelvis = makeBox(0.41, 0.16, 0.22, pantsMat);
  pelvis.position.y = 0.85;
  body.add(pelvis);

  // Belt
  const belt = makeBox(0.425, 0.045, 0.235, getMat('#201a15', 0.38, 0.35));
  belt.position.y = 0.91;
  body.add(belt);
  const buckle = makeBox(0.07, 0.048, 0.02, getMat('#c9a646', 0.25, 0.85));
  buckle.position.set(0, 0.91, 0.12);
  body.add(buckle);

  // TORSO
  const torso = makeBox(0.43, 0.46, 0.23, shirtMat);
  torso.position.y = 1.15;
  body.add(torso);

  // Collar / shirt trim
  const collar = makeBox(0.22, 0.06, 0.21, accentMat);
  collar.position.set(0, 1.38, 0.01);
  body.add(collar);

  // Accessories
  if (def.accessory === 'backpack') {
    const pack = makeBox(0.32, 0.38, 0.16, getMat('#2c3036', 0.72, 0.08));
    pack.position.set(0, 1.16, -0.18);
    body.add(pack);
    const pocket = makeBox(0.24, 0.15, 0.04, accentMat);
    pocket.position.set(0, 1.07, -0.27);
    body.add(pocket);
  } else if (def.accessory === 'tie') {
    const shirtFront = makeBox(0.14, 0.34, 0.02, getMat('#ebe7dc', 0.75, 0.0));
    shirtFront.position.set(0, 1.18, 0.115);
    body.add(shirtFront);
    const tie = makeBox(0.055, 0.3, 0.026, accentMat);
    tie.position.set(0, 1.17, 0.122);
    body.add(tie);
  } else if (def.accessory === 'vest') {
    const vest = makeBox(0.45, 0.36, 0.25, accentMat);
    vest.position.y = 1.13;
    body.add(vest);
    const stripe = makeBox(0.455, 0.04, 0.255, getMat('#e5e7eb', 0.3, 0.5));
    stripe.position.y = 1.06;
    body.add(stripe);
  } else if (def.accessory === 'toolbelt') {
    const pouchL = makeBox(0.11, 0.12, 0.09, getMat('#5a4028', 0.75, 0.1));
    pouchL.position.set(-0.22, 0.91, 0.06);
    const pouchR = makeBox(0.11, 0.12, 0.09, getMat('#5a4028', 0.75, 0.1));
    pouchR.position.set(0.22, 0.91, 0.06);
    body.add(pouchL, pouchR);
  } else if (def.accessory === 'badge') {
    const badge = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.04, 0)),
      getMat('#d4af37', 0.22, 0.9),
    );
    badge.position.set(-0.11, 1.24, 0.125);
    body.add(badge);
  } else if (def.accessory === 'scarf') {
    const scarf = makeBox(0.32, 0.09, 0.26, accentMat);
    scarf.position.set(0, 1.38, 0.01);
    const tail = makeBox(0.08, 0.22, 0.04, accentMat);
    tail.position.set(0.09, 1.25, 0.13);
    body.add(scarf, tail);
  } else if (def.accessory === 'apron') {
    const apron = makeBox(0.36, 0.54, 0.03, accentMat);
    apron.position.set(0, 0.96, 0.125);
    body.add(apron);
  } else if (def.accessory === 'coat') {
    const flap = makeBox(0.45, 0.26, 0.24, shirtMat);
    flap.position.y = 0.81;
    body.add(flap);
  } else if (def.accessory === 'satchel') {
    const bag = makeBox(0.09, 0.19, 0.18, getMat('#4b3524', 0.7, 0.1));
    bag.position.set(0.24, 0.91, -0.02);
    body.add(bag);
  }

  // ARMS (pivoted at shoulder y = 1.34)
  const buildArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.285, 1.34, 0);

    const upper = makeBox(0.13, 0.28, 0.135, shirtMat);
    upper.position.y = -0.14;
    armGroup.add(upper);

    const forearm = makeBox(0.115, 0.25, 0.12, shirtMat);
    forearm.position.y = -0.37;
    armGroup.add(forearm);

    const hand = makeBox(0.1, 0.11, 0.1, skinMat);
    hand.position.y = -0.52;
    armGroup.add(hand);

    return armGroup;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm, rightArm);

  // Flashlight beam cone attached to right hand (visible when remote player toggles flashlight)
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.95, 5.2, 16, 1, true));
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, 2.6);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(coneMat);
  const flashlightCone = new THREE.Mesh(coneGeo, coneMat);
  flashlightCone.position.set(0, -0.42, 0.12);
  flashlightCone.visible = false;
  rightArm.add(flashlightCone);

  // HEAD (pivoted at neck y = 1.41)
  const head = new THREE.Group();
  head.position.y = 1.41;
  body.add(head);

  const neck = makeBox(0.13, 0.08, 0.13, skinMat);
  neck.position.y = 0.03;
  head.add(neck);

  const skull = makeBox(0.28, 0.29, 0.27, skinMat);
  skull.position.y = 0.19;
  head.add(skull);

  // Eyes & brows
  const eyeMat = getMat('#161412', 0.25, 0.1);
  const eyeL = makeBox(0.045, 0.036, 0.02, eyeMat);
  eyeL.position.set(-0.062, 0.205, 0.132);
  const eyeR = makeBox(0.045, 0.036, 0.02, eyeMat);
  eyeR.position.set(0.062, 0.205, 0.132);
  head.add(eyeL, eyeR);

  // Hair cap
  const hairTop = makeBox(0.3, 0.09, 0.29, hairMat);
  hairTop.position.set(0, 0.32, -0.01);
  const hairBack = makeBox(0.295, 0.22, 0.09, hairMat);
  hairBack.position.set(0, 0.21, -0.115);
  head.add(hairTop, hairBack);

  if (def.isLongHair) {
    const hairFallL = makeBox(0.07, 0.3, 0.14, hairMat);
    hairFallL.position.set(-0.14, 0.08, -0.06);
    const hairFallR = makeBox(0.07, 0.3, 0.14, hairMat);
    hairFallR.position.set(0.14, 0.08, -0.06);
    head.add(hairFallL, hairFallR);
  }

  if (def.hasBeard) {
    const beard = makeBox(0.26, 0.09, 0.09, hairMat);
    beard.position.set(0, 0.085, 0.105);
    head.add(beard);
  }

  if (def.hasGlasses) {
    const frameMat = getMat('#1b1c1f', 0.3, 0.8);
    const gL = makeBox(0.09, 0.06, 0.02, frameMat);
    gL.position.set(-0.065, 0.205, 0.14);
    const gR = makeBox(0.09, 0.06, 0.02, frameMat);
    gR.position.set(0.065, 0.205, 0.14);
    const bridge = makeBox(0.04, 0.016, 0.02, frameMat);
    bridge.position.set(0, 0.21, 0.14);
    head.add(gL, gR, bridge);
  }

  // Headgear variations (gives massive silhouette distinction across 24 characters)
  if (def.headgear === 'hardhat') {
    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
      getMat('#eab308', 0.3, 0.15),
    );
    dome.position.set(0, 0.27, 0);
    const brim = makeBox(0.36, 0.028, 0.38, getMat('#ca8a04', 0.35, 0.15));
    brim.position.set(0, 0.275, 0.03);
    head.add(dome, brim);
  } else if (def.headgear === 'police_cap') {
    const top = makeBox(0.33, 0.09, 0.32, getMat('#1d2d44', 0.55, 0.1));
    top.position.set(0, 0.34, 0.01);
    const bill = makeBox(0.28, 0.025, 0.14, getMat('#0d121a', 0.25, 0.25));
    bill.position.set(0, 0.29, 0.17);
    const capBadge = makeBox(0.06, 0.06, 0.02, getMat('#d4af37', 0.2, 0.9));
    capBadge.position.set(0, 0.345, 0.175);
    head.add(top, bill, capBadge);
  } else if (def.headgear === 'cap' || def.headgear === 'visor') {
    const cap = makeBox(0.3, 0.08, 0.29, accentMat);
    cap.position.set(0, 0.335, 0);
    const brim = makeBox(0.26, 0.025, 0.14, accentMat);
    brim.position.set(0, 0.295, 0.18);
    head.add(cap, brim);
  } else if (def.headgear === 'beanie') {
    const beanie = makeBox(0.31, 0.15, 0.3, accentMat);
    beanie.position.set(0, 0.33, -0.01);
    const cuff = makeBox(0.325, 0.06, 0.315, getMat('#2c2824', 0.85, 0));
    cuff.position.set(0, 0.275, -0.01);
    head.add(beanie, cuff);
  } else if (def.headgear === 'fedora') {
    const brim = makeBox(0.42, 0.025, 0.42, getMat('#1f1d1b', 0.72, 0.05));
    brim.position.set(0, 0.3, 0);
    const crown = makeBox(0.26, 0.13, 0.28, getMat('#252220', 0.72, 0.05));
    crown.position.set(0, 0.365, 0);
    const band = makeBox(0.27, 0.03, 0.29, accentMat);
    band.position.set(0, 0.325, 0);
    head.add(brim, crown, band);
  } else if (def.headgear === 'headphones') {
    const arc = makeBox(0.34, 0.04, 0.06, accentMat);
    arc.position.set(0, 0.36, 0);
    const earL = makeBox(0.06, 0.12, 0.11, getMat('#1a1a1d', 0.4, 0.4));
    earL.position.set(-0.17, 0.2, 0);
    const earR = makeBox(0.06, 0.12, 0.11, getMat('#1a1a1d', 0.4, 0.4));
    earR.position.set(0.17, 0.2, 0);
    head.add(arc, earL, earR);
  } else if (def.headgear === 'beret') {
    const beret = makeBox(0.34, 0.07, 0.32, accentMat);
    beret.position.set(0.02, 0.35, -0.01);
    beret.rotation.z = -0.15;
    head.add(beret);
  } else if (def.headgear === 'hood') {
    const hood = makeBox(0.34, 0.34, 0.33, shirtMat);
    hood.position.set(0, 0.21, -0.03);
    head.add(hood);
  } else if (def.headgear === 'bandana') {
    const band = makeBox(0.31, 0.065, 0.3, accentMat);
    band.position.set(0, 0.285, 0);
    head.add(band);
  }

  // Name tag sprite floating cleanly above head
  const nameTex = createNameTagTexture(displayName, false);
  disposables.push(nameTex);
  const nameMat = new THREE.SpriteMaterial({
    map: nameTex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  disposables.push(nameMat);
  const nameSprite = new THREE.Sprite(nameMat);
  nameSprite.scale.set(1.25, 0.28, 1);
  nameSprite.position.set(0, 2.08 * def.heightScale, 0);
  root.add(nameSprite);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    nameSprite,
    speakRing,
    flashlightCone,
    animTime: Math.random() * 10,
    lastSpeaking: false,
    name: displayName,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function updateCharacterAnimation(
  ch: ArticulatedCharacter,
  dt: number,
  moving: boolean,
  sprinting: boolean,
  grounded: boolean,
  alive: boolean,
  arrested: boolean,
  speaking: boolean,
  pitch: number,
  flashlightOn: boolean,
) {
  ch.flashlightCone.visible = alive && flashlightOn;

  if (ch.lastSpeaking !== speaking) {
    ch.lastSpeaking = speaking;
    const oldMap = ch.nameSprite.material.map;
    ch.nameSprite.material.map = createNameTagTexture(ch.name, speaking);
    ch.nameSprite.material.needsUpdate = true;
    oldMap?.dispose();
  }
  ch.speakRing.visible = alive && speaking;

  if (!alive) {
    // Lie flat on the floor when eliminated or arrested out
    ch.body.rotation.x = THREE.MathUtils.damp(ch.body.rotation.x, -Math.PI / 2, 10, dt);
    ch.body.position.y = THREE.MathUtils.damp(ch.body.position.y, 0.16, 10, dt);
    ch.leftLeg.rotation.x = THREE.MathUtils.damp(ch.leftLeg.rotation.x, 0.1, 8, dt);
    ch.rightLeg.rotation.x = THREE.MathUtils.damp(ch.rightLeg.rotation.x, -0.1, 8, dt);
    ch.leftArm.rotation.x = THREE.MathUtils.damp(ch.leftArm.rotation.x, -0.35, 8, dt);
    ch.rightArm.rotation.x = THREE.MathUtils.damp(ch.rightArm.rotation.x, 0.25, 8, dt);
    ch.nameSprite.visible = false;
    return;
  }

  ch.nameSprite.visible = true;

  const rate = !grounded ? 3 : moving ? (sprinting ? 12.5 : 8.2) : 2.1;
  ch.animTime += dt * rate;

  if (arrested) {
    ch.body.rotation.x = THREE.MathUtils.damp(ch.body.rotation.x, 0.08, 10, dt);
    ch.body.position.y = THREE.MathUtils.damp(ch.body.position.y, 0, 10, dt);
    ch.leftArm.rotation.x = THREE.MathUtils.damp(ch.leftArm.rotation.x, -0.55, 8, dt);
    ch.rightArm.rotation.x = THREE.MathUtils.damp(ch.rightArm.rotation.x, -0.55, 8, dt);
    return;
  }

  if (!grounded) {
    // Jump pose
    ch.body.rotation.x = THREE.MathUtils.damp(ch.body.rotation.x, 0.1, 10, dt);
    ch.leftLeg.rotation.x = THREE.MathUtils.damp(ch.leftLeg.rotation.x, 0.45, 10, dt);
    ch.rightLeg.rotation.x = THREE.MathUtils.damp(ch.rightLeg.rotation.x, -0.35, 10, dt);
    ch.leftArm.rotation.x = THREE.MathUtils.damp(ch.leftArm.rotation.x, -0.65, 10, dt);
    ch.rightArm.rotation.x = THREE.MathUtils.damp(ch.rightArm.rotation.x, -0.45, 10, dt);
  } else if (moving) {
    const amp = sprinting ? 0.85 : 0.56;
    const swing = Math.sin(ch.animTime) * amp;
    const bob = Math.abs(Math.cos(ch.animTime)) * (sprinting ? 0.08 : 0.045);

    ch.body.position.y = THREE.MathUtils.damp(ch.body.position.y, bob, 14, dt);
    ch.body.rotation.x = THREE.MathUtils.damp(ch.body.rotation.x, sprinting ? 0.14 : 0.04, 10, dt);
    ch.leftLeg.rotation.x = swing;
    ch.rightLeg.rotation.x = -swing;
    ch.leftArm.rotation.x = -swing * 0.85;
    ch.rightArm.rotation.x = flashlightOn ? -1.05 : swing * 0.85;
  } else {
    // Idle breathing
    const breath = Math.sin(ch.animTime) * 0.015;
    ch.body.position.y = THREE.MathUtils.damp(ch.body.position.y, breath, 8, dt);
    ch.body.rotation.x = THREE.MathUtils.damp(ch.body.rotation.x, 0, 8, dt);
    ch.leftLeg.rotation.x = THREE.MathUtils.damp(ch.leftLeg.rotation.x, 0, 10, dt);
    ch.rightLeg.rotation.x = THREE.MathUtils.damp(ch.rightLeg.rotation.x, 0, 10, dt);
    ch.leftArm.rotation.x = THREE.MathUtils.damp(ch.leftArm.rotation.x, 0.04 * Math.sin(ch.animTime), 8, dt);
    ch.rightArm.rotation.x = THREE.MathUtils.damp(
      ch.rightArm.rotation.x,
      flashlightOn ? -1.05 : -0.04 * Math.sin(ch.animTime),
      8,
      dt,
    );
  }

  ch.head.rotation.x = THREE.MathUtils.clamp(-pitch * 0.45, -0.45, 0.45);
}
