'use client';
import { useState, useRef, useEffect, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations, OrbitControls, Environment, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
// 3D GLB Character Component
function GLBCharacter({ url, aspectColor }: { url: string; aspectColor: string }) {
  const group = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(url);
  const { actions, names } = useAnimations(animations, group);

  useEffect(() => {
    // Setup shadows
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  useEffect(() => {
    // Play the first available animation or 'Idle' if exists
    const idleAction = actions['Idle'] || actions[names[0]];
    if (idleAction) {
      idleAction.reset().fadeIn(0.5).play();
    }
    return () => {
      if (idleAction) {
        idleAction.fadeOut(0.5);
      }
    };
  }, [actions, names]);

  // Base rotation to face forward (character faces camera)
  // Model default faces diagonally, adjust to face directly at camera
  // -45 degrees minus ~8 more degrees to center better
  const baseRotation = -Math.PI / 4 - Math.PI / 22; // About -53 degrees to face camera straight on
  
  // Gentle floating animation with subtle sway
  useFrame((state) => {
    if (group.current) {
      group.current.position.y = Math.sin(state.clock.elapsedTime * 1.2) * 0.012;
      // Subtle sway around base facing direction
      group.current.rotation.y = baseRotation + Math.sin(state.clock.elapsedTime * 0.4) * 0.08;
    }
  });

  return (
    <>
      {/* Character group - rotates to face camera */}
      <group ref={group} scale={1.0} position={[0, -0.15, 0]} rotation={[0, baseRotation, 0]}>
        <primitive object={scene} />
      </group>
    </>
  );
}

// Fixed platform that counter-rotates to stay level when using OrbitControls
function FixedPlatform({ color }: { color: string }) {
  const platformRef = useRef<THREE.Mesh>(null);
  
  // Counter-rotate to stay fixed as camera orbits
  useFrame(({ camera }) => {
    if (platformRef.current) {
      // Keep platform facing up regardless of camera rotation
      // Extract camera's azimuth angle and counter-rotate
      const azimuth = Math.atan2(camera.position.x, camera.position.z);
      platformRef.current.rotation.y = azimuth;
    }
  });

  return (
    <mesh ref={platformRef} position={[0, -0.67, 0]}>
      <cylinderGeometry args={[0.35, 0.4, 0.04, 32]} />
      <meshStandardMaterial color={color} metalness={0.7} roughness={0.25} />
    </mesh>
  );
}

// Preload the model
useGLTF.preload('/char1.glb');

// Loading spinner for 3D scene
function LoadingSpinner({ color }: { color: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <div 
        className="w-8 h-8 border-3 border-t-transparent rounded-full animate-spin"
        style={{ borderColor: `${color}40`, borderTopColor: color }}
      />
    </div>
  );
}

// 3D Scene wrapper
export default function Character3DScene({ aspectColor }: { aspectColor: string }) {
  const [isLoading, setIsLoading] = useState(true);

  return (
    <>
      {isLoading && <LoadingSpinner color={aspectColor} />}
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.3, 2.0], fov: 40 }}
        shadows
        gl={{ antialias: true, alpha: true }}
        style={{ background: 'transparent' }}
        onCreated={() => setIsLoading(false)}
      >
        <Suspense fallback={null}>
          {/* Lighting */}
          <ambientLight intensity={0.8} />
          <directionalLight 
            position={[3, 5, 3]} 
            intensity={1} 
            castShadow 
            shadow-mapSize-width={512}
            shadow-mapSize-height={512}
          />
          <pointLight position={[-2, 2, -1]} intensity={0.4} color={aspectColor} />
          <pointLight position={[2, 2, 1]} intensity={0.3} color="#fff" />

          {/* Character */}
          <GLBCharacter url="/char1.glb" aspectColor={aspectColor} />

          {/* Platform - stays fixed when rotating */}
          <FixedPlatform color={aspectColor} />

          {/* Ground shadow */}
          <ContactShadows frames={1}
            position={[0, -0.67, 0]}
            opacity={0.5}
            scale={1.5}
            blur={2}
            far={1}
          />

          {/* Environment for reflections */}
          <Environment preset="city" />
        </Suspense>
        
        <OrbitControls
          enableZoom={false}
          enablePan={false}
          minPolarAngle={Math.PI / 2.5}
          maxPolarAngle={Math.PI / 2}
          minAzimuthAngle={-Math.PI / 8}
          maxAzimuthAngle={Math.PI / 8}
        />
      </Canvas>
    </>
  );
}
