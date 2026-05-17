/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import Swal from 'sweetalert2';
import { Renderer, Stave, StaveNote, Voice, Formatter, Accidental } from 'vexflow';

// We'll load aubio from the CDN to ensure it works exactly as in the original snippet,
// as the npm package might have different WASM loading requirements.
const AUBIO_CDN = "https://cdn.jsdelivr.net/npm/aubiojs@0.1.1/build/aubio.min.js";

interface DetectedNote {
  name: string;
  value: number;
  cents: number;
  octave: number;
  frequency: number;
}

const NOTE_STRINGS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export default function App() {
  const [a4, setA4] = useState(440);
  const [isAutoMode, setIsAutoMode] = useState(true);
  const [currentNote, setCurrentNote] = useState<DetectedNote | null>(null);
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null);
  const [selectedScale, setSelectedScale] = useState("");
  const [selectedClef, setSelectedClef] = useState("treble");
  const [loading, setLoading] = useState(true);

  const tunerRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const meterPointerRef = useRef<HTMLDivElement>(null);
  const activeNotesListRef = useRef<HTMLDivElement>(null);
  const notesListRef = useRef<HTMLDivElement>(null);
  const staffRef = useRef<HTMLDivElement>(null);
  const lastNoteNameRef = useRef<string>("");

  const scales: Record<string, string[]> = {
    'C Major': ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C', 'C', 'B', 'A', 'G', 'F', 'E', 'D', 'C'],
    'C# Major': ['C#', 'D#', 'F', 'F#', 'G#', 'A#', 'C', 'C#', 'C#', 'C', 'A#', 'G#', 'F#', 'F', 'D#', 'C#'],
    'D Major': ['D', 'E', 'F#', 'G', 'A', 'B', 'C#', 'D', 'D', 'C#', 'B', 'A', 'G', 'F#', 'E', 'D'],
    'Eb Major': ['D#', 'F', 'G', 'G#', 'A#', 'C', 'D', 'D#', 'D#', 'D', 'C', 'A#', 'G#', 'G', 'F', 'D#'],
    'E Major': ['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#', 'E', 'E', 'D#', 'C#', 'B', 'A', 'G#', 'F#', 'E'],
    'F Major': ['F', 'G', 'A', 'A#', 'C', 'D', 'E', 'F', 'F', 'E', 'D', 'C', 'A#', 'A', 'G', 'F'],
    'F# Major': ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'F', 'F#', 'F#', 'F', 'D#', 'C#', 'B', 'A#', 'G#', 'F#'],
    'G Major': ['G', 'A', 'B', 'C', 'D', 'E', 'F#', 'G', 'G', 'F#', 'E', 'D', 'C', 'B', 'A', 'G'],
    'Ab Major': ['G#', 'A#', 'C', 'C#', 'D#', 'F', 'G', 'G#', 'G#', 'G', 'F', 'D#', 'C#', 'C', 'A#', 'G#'],
    'A Major': ['A', 'B', 'C#', 'D', 'E', 'F#', 'G#', 'A', 'A', 'G#', 'F#', 'E', 'D', 'C#', 'B', 'A'],
    'Bb Major': ['A#', 'C', 'D', 'D#', 'F', 'G', 'A', 'A#', 'A#', 'A', 'G', 'F', 'D#', 'D', 'C', 'A#'],
    'B Major': ['B', 'C#', 'D#', 'E', 'F#', 'G#', 'A#', 'B', 'B', 'A#', 'G#', 'F#', 'E', 'D#', 'C#', 'B'],
    'A Minor': ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'A', 'A', 'G', 'F', 'E', 'D', 'C', 'B', 'A'],
    'Bb Minor': ['A#', 'C', 'C#', 'D#', 'F', 'F#', 'G#', 'A#', 'A#', 'G#', 'F#', 'F', 'D#', 'C#', 'C', 'A#'],
    'B Minor': ['B', 'C#', 'D', 'E', 'F#', 'G', 'A', 'B', 'B', 'A', 'G', 'F#', 'E', 'D', 'C#', 'B'],
    'C Minor': ['C', 'D', 'D#', 'F', 'G', 'G#', 'A#', 'C', 'C', 'A#', 'G#', 'G', 'F', 'D#', 'D', 'C'],
    'C# Minor': ['C#', 'D#', 'E', 'F#', 'G#', 'A', 'B', 'C#', 'C#', 'B', 'A', 'G#', 'F#', 'E', 'D#', 'C#'],
    'D Minor': ['D', 'E', 'F', 'G', 'A', 'A#', 'C', 'D', 'D', 'C', 'A#', 'A', 'G', 'F', 'E', 'D'],
    'Eb Minor': ['D#', 'F', 'F#', 'G#', 'A#', 'B', 'C#', 'D#', 'D#', 'C#', 'B', 'A#', 'G#', 'F#', 'F', 'D#'],
    'E Minor': ['E', 'F#', 'G', 'A', 'B', 'C', 'D', 'E', 'E', 'D', 'C', 'B', 'A', 'G', 'F#', 'E'],
    'F Minor': ['F', 'G', 'G#', 'A#', 'C', 'C#', 'D#', 'F', 'F', 'D#', 'C#', 'C', 'A#', 'G#', 'G', 'F'],
    'F# Minor': ['F#', 'G#', 'A', 'B', 'C#', 'D', 'E', 'F#', 'F#', 'E', 'D', 'C#', 'B', 'A', 'G#', 'F#'],
    'G Minor': ['G', 'A', 'A#', 'C', 'D', 'D#', 'F', 'G', 'G', 'F', 'D#', 'D', 'C', 'A#', 'A', 'G'],
    'Ab Minor': ['G#', 'A#', 'B', 'C#', 'D#', 'E', 'F#', 'G#', 'G#', 'F#', 'E', 'D#', 'C#', 'B', 'A#', 'G#'],
    'A Harmonic Minor': ['A', 'B', 'C', 'D', 'E', 'F', 'G#', 'A', 'A', 'G#', 'F', 'E', 'D', 'C', 'B', 'A'],
    'Bb Harmonic Minor': ['A#', 'C', 'C#', 'D#', 'F', 'F#', 'A', 'A#', 'A#', 'A', 'F#', 'F', 'D#', 'C#', 'C', 'A#'],
    'B Harmonic Minor': ['B', 'C#', 'D', 'E', 'F#', 'G', 'A#', 'B', 'B', 'A#', 'G', 'F#', 'E', 'D', 'C#', 'B'],
    'C Harmonic Minor': ['C', 'D', 'D#', 'F', 'G', 'G#', 'B', 'C', 'C', 'B', 'G#', 'G', 'F', 'D#', 'D', 'C'],
    'C# Harmonic Minor': ['C#', 'D#', 'E', 'F#', 'G#', 'A', 'C', 'C#', 'C#', 'C', 'A', 'G#', 'F#', 'E', 'D#', 'C#'],
    'D Harmonic Minor': ['D', 'E', 'F', 'G', 'A', 'A#', 'C#', 'D', 'D', 'C#', 'A#', 'A', 'G', 'F', 'E', 'D'],
    'Eb Harmonic Minor': ['D#', 'F', 'F#', 'G#', 'A#', 'B', 'D', 'D#', 'D#', 'D', 'B', 'A#', 'G#', 'F#', 'F', 'D#'],
    'E Harmonic Minor': ['E', 'F#', 'G', 'A', 'B', 'C', 'D#', 'E', 'E', 'D#', 'C', 'B', 'A', 'G', 'F#', 'E'],
    'F Harmonic Minor': ['F', 'G', 'G#', 'A#', 'C', 'C#', 'E', 'F', 'F', 'E', 'C#', 'C', 'A#', 'G#', 'G', 'F'],
    'F# Harmonic Minor': ['F#', 'G#', 'A', 'B', 'C#', 'D', 'F', 'F#', 'F#', 'F', 'D', 'C#', 'B', 'A', 'G#', 'F#'],
    'G Harmonic Minor': ['G', 'A', 'A#', 'C', 'D', 'D#', 'F#', 'G', 'G', 'F#', 'D#', 'D', 'C', 'A#', 'A', 'G'],
    'Ab Harmonic Minor': ['G#', 'A#', 'B', 'C#', 'D#', 'E', 'G', 'G#', 'G#', 'G', 'E', 'D#', 'C#', 'B', 'A#', 'G#'],
    'A Melodic Minor': ['A', 'B', 'C', 'D', 'E', 'F#', 'G#', 'A', 'A', 'G', 'F', 'E', 'D', 'C', 'B', 'A'],
    'Bb Melodic Minor': ['A#', 'C', 'C#', 'D#', 'F', 'G', 'A', 'A#', 'A#', 'G#', 'F#', 'F', 'D#', 'C#', 'C', 'A#'],
    'B Melodic Minor': ['B', 'C#', 'D', 'E', 'F#', 'G#', 'A#', 'B', 'B', 'A', 'G', 'F#', 'E', 'D', 'C#', 'B'],
    'C Melodic Minor': ['C', 'D', 'D#', 'F', 'G', 'A', 'B', 'C', 'C', 'A#', 'G#', 'G', 'F', 'D#', 'D', 'C'],
    'C# Melodic Minor': ['C#', 'D#', 'E', 'F#', 'G#', 'A#', 'C', 'C#', 'C#', 'B', 'A', 'G#', 'F#', 'E', 'D#', 'C#'],
    'D Melodic Minor': ['D', 'E', 'F', 'G', 'A', 'B', 'C#', 'D', 'D', 'C', 'A#', 'A', 'G', 'F', 'E', 'D'],
    'Eb Melodic Minor': ['D#', 'F', 'F#', 'G#', 'A#', 'C', 'D', 'D#', 'D#', 'C#', 'B', 'A#', 'G#', 'F#', 'F', 'D#'],
    'E Melodic Minor': ['E', 'F#', 'G', 'A', 'B', 'C#', 'D#', 'E', 'E', 'D', 'C', 'B', 'A', 'G', 'F#', 'E'],
    'F Melodic Minor': ['F', 'G', 'G#', 'A#', 'C', 'D', 'E', 'F', 'F', 'D#', 'C#', 'C', 'A#', 'G#', 'G', 'F'],
    'F# Melodic Minor': ['F#', 'G#', 'A', 'B', 'C#', 'D#', 'F', 'F#', 'F#', 'E', 'D', 'C#', 'B', 'A', 'G#', 'F#'],
    'G Melodic Minor': ['G', 'A', 'A#', 'C', 'D', 'E', 'F#', 'G', 'G', 'F', 'D#', 'D', 'C', 'A#', 'A', 'G'],
    'Ab Melodic Minor': ['G#', 'A#', 'B', 'C#', 'D#', 'F', 'G', 'G#', 'G#', 'F#', 'E', 'D#', 'C#', 'B', 'A#', 'G#'],
    'C Chromatic': ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C', 'B', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C'],
    'C# Chromatic': ['C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'C#', 'C', 'B', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#'],
    'D Chromatic': ['D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D', 'C#', 'C', 'B', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D'],
    'Eb Chromatic': ['D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'D#', 'D', 'C#', 'C', 'B', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#'],
    'E Chromatic': ['E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'E', 'D#', 'D', 'C#', 'C', 'B', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E'],
    'F Chromatic': ['F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F', 'E', 'D#', 'D', 'C#', 'C', 'B', 'A#', 'A', 'G#', 'G', 'F#', 'F'],
    'F# Chromatic': ['F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C', 'B', 'A#', 'A', 'G#', 'G', 'F#'],
    'G Chromatic': ['G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C', 'B', 'A#', 'A', 'G#', 'G'],
    'Ab Chromatic': ['G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C', 'B', 'A#', 'A', 'G#'],
    'A Chromatic': ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C', 'B', 'A#', 'A'],
    'Bb Chromatic': ['A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C', 'B', 'A#'],
    'B Chromatic': ['B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'B', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C', 'B'],
    'C Pentatonic Major': ['C', 'D', 'E', 'G', 'A', 'C', 'C', 'A', 'G', 'E', 'D', 'C'],
    'C# Pentatonic Major': ['C#', 'D#', 'F', 'G#', 'A#', 'C#', 'C#', 'A#', 'G#', 'F', 'D#', 'C#'],
    'D Pentatonic Major': ['D', 'E', 'F#', 'A', 'B', 'D', 'D', 'B', 'A', 'F#', 'E', 'D'],
    'Eb Pentatonic Major': ['D#', 'F', 'G', 'A#', 'C', 'D#', 'D#', 'C', 'A#', 'G', 'F', 'D#'],
    'E Pentatonic Major': ['E', 'F#', 'G#', 'B', 'C#', 'E', 'E', 'C#', 'B', 'G#', 'F#', 'E'],
    'F Pentatonic Major': ['F', 'G', 'A', 'C', 'D', 'F', 'F', 'D', 'C', 'A', 'G', 'F'],
    'F# Pentatonic Major': ['F#', 'G#', 'A#', 'C#', 'D#', 'F#', 'F#', 'D#', 'C#', 'A#', 'G#', 'F#'],
    'G Pentatonic Major': ['G', 'A', 'B', 'D', 'E', 'G', 'G', 'E', 'D', 'B', 'A', 'G'],
    'Ab Pentatonic Major': ['G#', 'A#', 'C', 'D#', 'F', 'G#', 'G#', 'F', 'D#', 'C', 'A#', 'G#'],
    'A Pentatonic Major': ['A', 'B', 'C#', 'E', 'F#', 'A', 'A', 'F#', 'E', 'C#', 'B', 'A'],
    'Bb Pentatonic Major': ['A#', 'C', 'D', 'F', 'G', 'A#', 'A#', 'G', 'F', 'D', 'C', 'A#'],
    'B Pentatonic Major': ['B', 'C#', 'D#', 'F#', 'G#', 'B', 'B', 'G#', 'F#', 'D#', 'C#', 'B'],
    'C Blues': ['C', 'D#', 'F', 'F#', 'G', 'A#', 'C', 'C', 'A#', 'G', 'F#', 'F', 'D#', 'C'],
    'C# Blues': ['C#', 'E', 'F#', 'G', 'G#', 'B', 'C#', 'C#', 'B', 'G#', 'G', 'F#', 'E', 'C#'],
    'D Blues': ['D', 'F', 'G', 'G#', 'A', 'C', 'D', 'D', 'C', 'A', 'G#', 'G', 'F', 'D'],
    'Eb Blues': ['D#', 'F#', 'G#', 'A', 'A#', 'C#', 'D#', 'D#', 'C#', 'A#', 'A', 'G#', 'F#', 'D#'],
    'E Blues': ['E', 'G', 'A', 'A#', 'B', 'D', 'E', 'E', 'D', 'B', 'A#', 'A', 'G', 'E'],
    'F Blues': ['F', 'G#', 'A#', 'B', 'C', 'D#', 'F', 'F', 'D#', 'C', 'B', 'A#', 'G#', 'F'],
    'F# Blues': ['F#', 'A', 'B', 'C', 'C#', 'E', 'F#', 'F#', 'E', 'C#', 'C', 'B', 'A', 'F#'],
    'G Blues': ['G', 'A#', 'C', 'C#', 'D', 'F', 'G', 'G', 'F', 'D', 'C#', 'C', 'A#', 'G'],
    'Ab Blues': ['G#', 'B', 'C#', 'D', 'D#', 'F#', 'G#', 'G#', 'F#', 'D#', 'D', 'C#', 'B', 'G#'],
    'A Blues': ['A', 'C', 'D', 'D#', 'E', 'G', 'A', 'A', 'G', 'E', 'D#', 'D', 'C', 'A'],
    'Bb Blues': ['A#', 'C#', 'D#', 'E', 'F', 'G#', 'A#', 'A#', 'G#', 'F', 'E', 'D#', 'C#', 'A#'],
    'B Blues': ['B', 'D', 'E', 'F', 'F#', 'A', 'B', 'B', 'A', 'F#', 'F', 'E', 'D', 'B']
  };

  const noteColors: Record<string, string> = {
    'C': '#fa1605', 'C#': '#fc4903', 'Db': '#fc4903',
    'D': '#f79a08', 'D#': '#f3c00c', 'Eb': '#f3c00c',
    'E': '#f3ed0c', 'F': '#b0ff00', 'F#': '#00FF00', 'Gb': '#00FF00',
    'G': '#53AC64', 'G#': '#00416A', 'Ab': '#00416A',
    'A': '#3033CF', 'A#': '#8f0af5', 'Bb': '#8f0af5', 'B': '#ff00b2'
  };

  // VexFlow rendering
  const renderStaff = useCallback((note: string, octave: number, clef: string) => {
    if (!staffRef.current) return;
    staffRef.current.innerHTML = '';
    
    const containerWidth = staffRef.current.clientWidth || 500;
    const containerHeight = staffRef.current.clientHeight || 250;

    const renderer = new Renderer(staffRef.current, Renderer.Backends.SVG);
    renderer.resize(containerWidth, containerHeight);
    const context = renderer.getContext();
    
    const stave = new Stave(10, 40, containerWidth - 20);
    stave.addClef(clef).setContext(context).draw();
    
    // Map internal notation to VexFlow
    const vexKey = `${note.toLowerCase()}/${octave}`;
    
    const staveNote = new StaveNote({
      keys: [vexKey],
      duration: 'q',
      clef: clef
    });
    
    if (note.includes('#')) {
      staveNote.addModifier(new Accidental('#'), 0);
    }

    const voice = new Voice({ numBeats: 1, beatValue: 4 });
    voice.addTickables([staveNote]);
    
    new Formatter().joinVoices([voice]).format([voice], 100);
    voice.draw(context, stave);
  }, []);

  const calculateOpacity = (cents: number) => {
    const absCents = Math.abs(cents);
    if (absCents <= 5) return 1.0;
    if (absCents <= 10) return 0.8;
    if (absCents <= 15) return 0.6;
    if (absCents <= 20) return 0.4;
    return 0.2;
  };

  useEffect(() => {
    // Initial A4 from localStorage
    const savedA4 = localStorage.getItem("a4");
    if (savedA4) setA4(parseInt(savedA4));

    // Load aubio from CDN
    const script = document.createElement("script");
    script.src = AUBIO_CDN;
    script.async = true;
    script.onload = () => {
      // Audio processing setup
      const initAudio = async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const AudioContext = (window.AudioContext || (window as any).webkitAudioContext);
          const audioContext = new AudioContext();
          const analyser = audioContext.createAnalyser();
          const bufferSize = 4096;
          const scriptProcessor = audioContext.createScriptProcessor(bufferSize, 1, 1);
          
          const aubioInstance = await (window as any).aubio();
          const pitchDetector = new aubioInstance.Pitch(
            "default",
            bufferSize,
            1,
            audioContext.sampleRate
          );

          audioContext.createMediaStreamSource(stream).connect(analyser);
          analyser.connect(scriptProcessor);
          scriptProcessor.connect(audioContext.destination);

          const freqData = new Uint8Array(analyser.frequencyBinCount);
          setFrequencyData(freqData);

          scriptProcessor.addEventListener("audioprocess", (event: any) => {
            const frequency = pitchDetector.do(event.inputBuffer.getChannelData(0));
            if (frequency) {
              const semitone = 69;
              const noteNum = 12 * (Math.log(frequency / a4) / Math.log(2)) + semitone;
              const roundedNoteNum = Math.round(noteNum);
              const standardFreq = a4 * Math.pow(2, (roundedNoteNum - semitone) / 12);
              const cents = Math.floor((1200 * Math.log(frequency / standardFreq)) / Math.log(2));
              const noteName = NOTE_STRINGS[roundedNoteNum % 12];
              const octave = Math.floor(roundedNoteNum / 12) - 1;

              const detected: DetectedNote = {
                name: noteName,
                value: roundedNoteNum,
                cents: cents,
                octave: octave,
                frequency: frequency
              };

              setCurrentNote(prev => {
                if (isAutoMode) {
                  // Replicate the manual "double check" logic
                  if (lastNoteNameRef.current === detected.name) {
                    return detected;
                  } else {
                    lastNoteNameRef.current = detected.name;
                    return prev;
                  }
                }
                return prev;
              });
            }
          });

          tunerRef.current = { audioContext, analyser, pitchDetector, scriptProcessor };
          setLoading(false);
          
          Swal.fire({
            title: "KeyTones Staff Tuner",
            text: "Click to start the tuner",
            confirmButtonText: "Start"
          }).then(() => {
            if (audioContext.state === 'suspended') {
              audioContext.resume();
            }
          });
        } catch (err) {
          console.error(err);
          Swal.fire("Microphone Error", "Microphone access is required.", "error");
        }
      };

      initAudio();
    };
    document.body.appendChild(script);

    return () => {
      if (tunerRef.current) {
        tunerRef.current.audioContext.close();
      }
      document.body.removeChild(script);
    };
  }, [a4, isAutoMode]);

  const [windowWidth, setWindowWidth] = useState(window.innerWidth);

  // Handle window resize for staff responsiveness
  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Update Staff when note, clef, or window size changes
  useEffect(() => {
    if (!loading) {
      if (currentNote) {
        renderStaff(currentNote.name, currentNote.octave, selectedClef);
      } else {
        renderStaff('C', 4, selectedClef); // Dummy note to show staff
      }
    }
  }, [loading, renderStaff, selectedClef, currentNote, windowWidth]);

  // Update visualizers
  useEffect(() => {
    if (canvasRef.current) {
      canvasRef.current.width = window.innerWidth;
      canvasRef.current.height = 150;
    }

    let animationFrame: number;
    const updateFrequencyBars = () => {
      if (tunerRef.current?.analyser && canvasRef.current && frequencyData) {
        const ctx = canvasRef.current.getContext("2d");
        if (ctx) {
          tunerRef.current.analyser.getByteFrequencyData(frequencyData);
          const length = 64;
          const width = canvasRef.current.width / length - 0.5;
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
          for (let i = 0; i < length; i++) {
            ctx.fillStyle = "#ecf0f1";
            ctx.fillRect(
              i * (width + 0.5),
              canvasRef.current.height - frequencyData[i],
              width,
              frequencyData[i]
            );
          }
        }
      }
      animationFrame = requestAnimationFrame(updateFrequencyBars);
    };
    updateFrequencyBars();
    return () => cancelAnimationFrame(animationFrame);
  }, [frequencyData]);

  // Handle note detected side effects
  useEffect(() => {
    if (currentNote) {
      // Update meter
      if (meterPointerRef.current) {
        const deg = (currentNote.cents / 50) * 45;
        meterPointerRef.current.style.transform = `rotate(${deg}deg)`;
      }

      // Add to active notes list
      const $activeNote = document.createElement("div");
      $activeNote.className = "active-note";
      $activeNote.textContent = currentNote.name;
      $activeNote.style.opacity = calculateOpacity(currentNote.cents).toString();
      $activeNote.style.backgroundColor = noteColors[currentNote.name] || '#3498db';
      if (activeNotesListRef.current) {
        activeNotesListRef.current.appendChild($activeNote);
      }

      // Scroll note list
      const noteEl = document.querySelector(`.note[data-value="${currentNote.value}"]`) as HTMLDivElement;
      if (noteEl && notesListRef.current) {
        notesListRef.current.scrollLeft = noteEl.offsetLeft - (notesListRef.current.clientWidth - noteEl.clientWidth) / 2;
      }
    }
  }, [currentNote, renderStaff]);

  const handleA4Click = () => {
    Swal.fire({
      title: 'Set Reference A4',
      input: 'number',
      inputValue: a4
    }).then((result) => {
      if (result.value && parseInt(result.value) !== a4) {
        const val = parseInt(result.value);
        setA4(val);
        localStorage.setItem("a4", val.toString());
      }
    });
  };

  const handleReset = () => {
    window.location.reload();
  };

  const handleNoteClick = (value: number, name: string, octave: number, frequency: number) => {
    if (isAutoMode) return;
    
    const detected: DetectedNote = {
      name,
      value,
      cents: 0,
      octave,
      frequency
    };
    setCurrentNote(detected);
  };

  const renderNotes = () => {
    const notes = [];
    for (let octave = 1; octave <= 8; octave++) {
      for (let n = 0; n < 12; n++) {
        const value = 12 * (octave + 1) + n;
        const name = NOTE_STRINGS[n];
        const isActive = currentNote?.value === value;
        const opacity = isActive ? calculateOpacity(currentNote.cents) : 0.5;
        const frequency = a4 * Math.pow(2, (value - 69) / 12);
        
        notes.push(
          <div
            key={value}
            className={`note ${isActive ? 'active' : ''}`}
            data-name={name}
            data-value={value}
            data-octave={octave}
            style={isActive ? { opacity: opacity } : {}}
            onClick={() => handleNoteClick(value, name, octave, frequency)}
          >
            {name[0]}
            <span className="note-sharp">{name[1] || ""}</span>
            <span className="note-octave">{octave}</span>
          </div>
        );
      }
    }
    return notes;
  };

  return (
    <div className="container">
      {loading && <div id="loading">Initializing Tuner...</div>}
      
      <h1>KeyTones Tuner</h1>
      
      <label htmlFor="scale-select">Choose a scale:</label>
      <select id="scale-select" value={selectedScale} onChange={(e) => setSelectedScale(e.target.value)}>
        <option value="">--Select a scale--</option>
        {Object.keys(scales).map(s => <option key={s} value={s}>{s}</option>)}
      </select>

      <div className="clef-select">
        <label htmlFor="clef-select">Choose a clef:</label>
        <select id="clef-select" value={selectedClef} onChange={(e) => setSelectedClef(e.target.value)}>
          <option value="treble">Treble Clef</option>
          <option value="bass">Bass Clef</option>
          <option value="alto">Alto Clef</option>
          <option value="tenor">Tenor Clef</option>
        </select>
      </div>
      
      <div id="note-display" className="note-container">
        {selectedScale && scales[selectedScale].map((note, i) => (
          <div 
            key={i} 
            className="note-bar" 
            style={{ backgroundColor: noteColors[note] || '#CCCCCC', opacity: 0.5, fontSize: 0 }}
          >
            {note}
          </div>
        ))}
      </div>

      <div id="staff-container" ref={staffRef}>
        {/* VexFlow Staff will render here */}
      </div>

      <div className="meter">
        <div className="meter-dot"></div>
        <div className="meter-pointer" ref={meterPointerRef}></div>
        {/* Scale marks */}
        {[...Array(11)].map((_, i) => (
          <div 
            key={i} 
            className={`meter-scale ${i % 5 === 0 ? 'meter-scale-strong' : ''}`}
            style={{ transform: `rotate(${i * 9 - 45}deg)` }}
          />
        ))}
      </div>

      <div className="notes">
        <div className="notes-list" ref={notesListRef}>
          {renderNotes()}
        </div>
        <div className="frequency">
          <span>{currentNote ? currentNote.frequency.toFixed(1) : "Hz"}</span>
        </div>
      </div>

      <div className="a4" onClick={handleA4Click}>
        A<sub>4</sub> = <span>{a4}</span> Hz
      </div>

      <label className="auto">
        Auto Mode
        <input 
          type="checkbox" 
          checked={isAutoMode} 
          onChange={(e) => setIsAutoMode(e.target.checked)} 
        />
      </label>

      <div>
        <button className="reset-button" onClick={handleReset}>Reset</button>
        <div className="active-notes-list" ref={activeNotesListRef}></div>
      </div>

      <div id="active-notes-container" className="active-notes-container">
        <canvas className="frequency-bars" ref={canvasRef}></canvas> 
      </div>

      <div className="footer">
        <p>MIT Open Source License</p>
      </div>
    </div>
  );
}
