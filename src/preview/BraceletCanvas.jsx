// The 3D bracelet. Loaded on its own (three.js is large) by BraceletScene.jsx.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Billboard, ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Color, Vector3 } from 'three';
import { beadTexture } from './beadPhoto';
import { radialFade, stoneTexture } from './stoneTexture';

const RING = 1; // strand radius in scene units

// Where the camera sits for each view; the bracelet always fills most of the frame.
const VIEWS = {
  front: { camera: [0, 2.35, 3.55], target: [0, -0.14, 0], fov: 34 },
};

// Stable pseudo-random 0..1 per bead index (same strand -> same look on every render).
const rand = (i, salt) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// Same colour, slightly different per bead, so the strand reads as natural stone, not plastic.
function beadColor(hex, i) {
  const c = new Color(hex || '#c6a75e');
  const hsl = {};
  c.getHSL(hsl);
  const wobble = Math.sin(i * 12.9898) * 0.5; // stable per index, -0.5..0.5
  c.setHSL(hsl.h, Math.min(1, hsl.s * (1 + wobble * 0.12)), Math.min(0.92, Math.max(0.06, hsl.l * (1 + wobble * 0.16))));
  return c;
}

/** A crystal without a usable photo: its colour as polished stone (veins, speckles, clear coat). */
function Bead({ color, hex, position, radius, index }) {
  const map = useMemo(() => stoneTexture(hex, index % 3), [hex, index]);
  const turn = useMemo(() => [rand(index, 6) * Math.PI, rand(index, 7) * Math.PI * 2, 0], [index]);
  const size = 0.97 + rand(index, 3) * 0.06;
  return (
    <mesh position={position} rotation={turn} scale={size} castShadow>
      <sphereGeometry args={[radius, 48, 48]} />
      <meshPhysicalMaterial map={map} color={color} roughness={0.16} clearcoat={1} clearcoatRoughness={0.06} metalness={0} envMapIntensity={1.25} />
    </mesh>
  );
}

/** The crystal's own photo, always facing the viewer (a round bead looks the same from any side). */
function PhotoBead({ texture, position, radius, index }) {
  const mat = useRef(null);
  const world = useMemo(() => new Vector3(), []);
  const spin = rand(index, 1) * Math.PI * 2;
  const mirror = rand(index, 2) > 0.5 ? -1 : 1;
  const size = radius * 2 * (0.97 + rand(index, 3) * 0.06); // natural stones are never all the same size
  // Beads on the far side of the strand are a little darker, as in a photo.
  useFrame(({ camera }) => {
    if (!mat.current) return;
    mat.current.parent?.getWorldPosition(world);
    const toCam = camera.position.clone().sub(world).normalize();
    const facing = world.clone().setY(0).normalize().dot(toCam.setY(0).normalize()); // 1 = front, -1 = back
    const shade = 0.62 + 0.38 * ((facing + 1) / 2);
    mat.current.color.setScalar(shade);
  });
  return (
    <Billboard position={position}>
      {/* At the bead's front surface (not its centre), so the thread through the bead stays hidden. */}
      <mesh position={[0, 0, radius * 0.92]} rotation={[0, 0, spin]} scale={[mirror, 1, 1]}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial ref={mat} map={texture} transparent alphaTest={0.35} toneMapped={false} />
      </mesh>
    </Billboard>
  );
}

/** Photo textures for the strand's crystals, keyed by image; null while loading or when unusable. */
function usePhotoTextures(beads) {
  const images = useMemo(() => [...new Set(beads.map((b) => b.image).filter(Boolean))], [beads]);
  const [map, setMap] = useState({});
  useEffect(() => {
    let alive = true;
    images.forEach((img) => {
      beadTexture(img).then((tex) => {
        if (alive) setMap((m) => (m[img] === tex ? m : { ...m, [img]: tex }));
      });
    });
    return () => {
      alive = false;
    };
  }, [images]);
  return map;
}

// A gold medallion on a jump ring, hanging from the front of the strand.
function Charm({ color, beadRadius, kind }) {
  const metal = { color, metalness: 0.85, roughness: 0.28, envMapIntensity: 2 };
  const z = RING + beadRadius * 0.55;
  return (
    <group position={[0, -beadRadius * 0.6, z]}>
      <mesh rotation={[0, Math.PI / 2, 0]} position={[0, -0.02, 0]}>
        <torusGeometry args={[0.045, 0.012, 12, 28]} />
        <meshStandardMaterial {...metal} />
      </mesh>
      {/* tipped back toward the viewer so the face catches the light */}
      <group position={[0, -0.16, 0.02]} rotation={[-0.55, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.105, 0.105, 0.022, 48]} />
          <meshStandardMaterial {...metal} />
        </mesh>
        {/* raised mark on the face: a ring for Om, a triangle for Sri Yantra */}
        <mesh position={[0, 0, 0.014]} rotation={kind === 'om' ? [0, 0, 0] : [0, 0, Math.PI]}>
          {kind === 'om' ? <torusGeometry args={[0.055, 0.009, 10, 32]} /> : <circleGeometry args={[0.06, 3]} />}
          <meshStandardMaterial {...metal} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

function Strand({ beads, metalColor, charmKind, threadColor }) {
  const n = beads.length || 18;
  const photos = usePhotoTextures(beads);
  // Beads sit touching all the way round, like a real strung bracelet.
  const radius = Math.min(0.2, Math.max(0.06, ((Math.PI * RING) / n) * 0.97));
  const slots = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        // start at the front so the charm hangs between the first and last bead
        // Hand-strung, not machine-perfect: each bead sits a hair in or out and up or down.
        const t = Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2 + (rand(i, 8) - 0.5) * (0.06 / n);
        const ring = RING * (1 + (rand(i, 4) - 0.5) * 0.018);
        return [Math.cos(t) * ring, (rand(i, 5) - 0.5) * 0.02, Math.sin(t) * ring];
      }),
    [n]
  );

  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[RING, 0.012, 8, 160]} />
        <meshStandardMaterial color={threadColor} roughness={0.7} />
      </mesh>
      {beads.length
        ? beads.map((b, i) =>
            photos[b.image] ? (
              <PhotoBead key={i} texture={photos[b.image]} position={slots[i]} radius={radius} index={i} />
            ) : (
              <Bead key={i} color={beadColor('#ffffff', i)} hex={b.colorHex} position={slots[i]} radius={radius} index={i} />
            )
          )
        : slots.map((p, i) => (
            <mesh key={i} position={p}>
              <sphereGeometry args={[radius, 24, 24]} />
              <meshStandardMaterial color="#2a2730" roughness={0.6} transparent opacity={0.55} />
            </mesh>
          ))}
      {metalColor && <Charm color={metalColor} beadRadius={radius} kind={charmKind} />}
    </group>
  );
}

// A soft velvet surface under the piece that fades into the frame, so the strand rests on something.
function Surface({ y }) {
  const fade = useMemo(() => radialFade(), []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow>
      <planeGeometry args={[9, 9]} />
      <meshPhysicalMaterial color="#2c1840" roughness={1} sheen={1} sheenRoughness={0.5} sheenColor="#8a5cb8" alphaMap={fade} transparent depthWrite={false} />
    </mesh>
  );
}

// Puts the camera back at the front pose whenever the view changes (e.g. before taking the picture).
function CameraRig({ view, reset }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  useEffect(() => {
    const v = VIEWS[view] || VIEWS.front;
    camera.position.set(...v.camera);
    camera.fov = v.fov;
    camera.updateProjectionMatrix();
    if (controls) {
      controls.target.set(...v.target);
      controls.update();
    }
  }, [view, reset, camera, controls]);
  return null;
}

// The still: the render on the studio's purple backdrop with a small wordmark, ready to save or share.
function composePicture(source) {
  const w = source.width;
  const h = source.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const bg = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.75);
  bg.addColorStop(0, '#3a1257');
  bg.addColorStop(1, '#12031f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0);
  ctx.font = `${Math.round(h * 0.035)}px Georgia, serif`;
  ctx.letterSpacing = `${Math.round(h * 0.01)}px`;
  ctx.fillStyle = 'rgba(233, 205, 140, 0.85)';
  ctx.textAlign = 'right';
  ctx.fillText('KUBERSTONES', w - h * 0.04, h - h * 0.045);
  return c.toDataURL('image/jpeg', 0.92);
}

// Grabs the front render as a still once the pose has settled, so Picture is a photo of this strand.
function PictureShot({ enabled, token, onShot }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!enabled || !onShot) return undefined;
    let frames = 0;
    let id = 0;
    const tick = () => {
      frames += 1;
      if (frames < 24) {
        id = requestAnimationFrame(tick);
        return;
      }
      try {
        onShot(composePicture(gl.domElement));
      } catch {
        /* a tainted canvas stays on the 3D view */
      }
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [enabled, token, gl, onShot]);
  return null;
}

export default function BraceletCanvas({ beads, view, metalColor, charmKind, threadColor = '#d8cfc2', onShot }) {
  const n = beads.length || 18;
  const beadRadius = Math.min(0.2, Math.max(0.06, ((Math.PI * RING) / n) * 0.97));
  const picture = view === 'picture';
  const spin = useRef(null);
  const shotToken = `${beads.map((b) => b.image || b.colorHex).join(',')}|${metalColor || ''}|${charmKind || ''}`;

  return (
    <Canvas dpr={[1, 2]} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }} camera={{ position: VIEWS.front.camera, fov: VIEWS.front.fov }} shadows>
      <CameraRig view="front" reset={view} />
      <PictureShot enabled={picture} token={shotToken} onShot={onShot} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.4} castShadow />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.4} position={[0, 4, 2]} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={1.4} position={[0, 1.5, 5]} scale={[5, 2, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#f3e3c3" position={[-4, 1, 1]} rotation-y={Math.PI / 2} scale={[4, 1.5, 1]} />
        <Lightformer form="ring" intensity={0.8} color="#c9b8ff" position={[4, 1, -2]} scale={2} />
      </Environment>

      <group ref={spin}>
        <Strand beads={beads} metalColor={metalColor} charmKind={charmKind} threadColor={threadColor} />
      </group>
      <Surface y={-beadRadius - 0.012} />

      <ContactShadows position={[0, -beadRadius - 0.01, 0]} opacity={0.6} scale={3.2} blur={2.2} far={1} color="#12031f" />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableZoom={false}
        enableRotate={!picture}
        autoRotate={!picture}
        autoRotateSpeed={0.7}
        minPolarAngle={0.35}
        maxPolarAngle={1.45}
      />
    </Canvas>
  );
}
