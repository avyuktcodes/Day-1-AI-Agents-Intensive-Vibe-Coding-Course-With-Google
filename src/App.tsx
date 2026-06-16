import React, { useEffect, useRef, useState } from "react";
import { GameEngine } from "./game/GameEngine";
import { GameState, SpellType } from "./types";
import { audio } from "./game/AudioEngine";
import { MAX_MANA, CANVAS_WIDTH, CANVAS_HEIGHT } from "./game/constants";
import { Loader2 } from "lucide-react";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [gameState, setGameState] = useState<GameState>(GameState.START);
  const [score, setScore] = useState(0);
  const [mana, setMana] = useState(0);
  const [level, setLevel] = useState(1);
  const [spellChoices, setSpellChoices] = useState<SpellType[]>([]);
  const [deathCause, setDeathCause] = useState("");
  const [coachMessage, setCoachMessage] = useState("");
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [highScore, setHighScore] = useState(0);
  const [activeSpells, setActiveSpells] = useState<SpellType[]>([]);
  const [orbiters, setOrbiters] = useState(0);

  useEffect(() => {
    setHighScore(parseInt(localStorage.getItem("arcane_hs") || "0"));
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new GameEngine(canvasRef.current);
    engineRef.current = engine;

    engine.onStateChange = (state) => setGameState(state);
    engine.onScoreChange = (s) => setScore(s);
    
    // Poll mana for HUD
    const manaInterval = setInterval(() => {
      if (engine.player) {
         setMana(engine.player.mana);
         setLevel(engine.level);
         setActiveSpells([...engine.player.spells]);
         setOrbiters(engine.player.orbiters);
      }
    }, 100);

    engine.onLevelUp = () => {
      const allSpells = [SpellType.MAGIC_MISSILE, SpellType.FIREBALL, SpellType.ICE_SHARD, SpellType.LIGHTNING];
      // pick 3 random
      const shuffled = allSpells.sort(() => 0.5 - Math.random());
      setSpellChoices(shuffled.slice(0, 3));
    };

    engine.onGameOver = async (cause, finalScore) => {
      setDeathCause(cause);
      setCoachMessage("");
      setLoadingCoach(true);
      try {
        const res = await fetch("/api/coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ score: finalScore, causeOfDeath: cause })
        });
        const data = await res.json();
        setCoachMessage(data.message);
      } catch (e) {
        setCoachMessage("The Void blocks my voice... you died poorly.");
      } finally {
        setLoadingCoach(false);
      }
      setHighScore(Math.max(highScore, finalScore));
    };

    // keybindings
    const handleKeyDown = (e: KeyboardEvent) => { engine.keys[e.key] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { engine.keys[e.key] = false; };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      engine.stop();
      clearInterval(manaInterval);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  const startGame = () => {
    audio.init();
    engineRef.current?.start();
  };

  const selectLevelUpSpell = (spell: SpellType) => {
    engineRef.current?.selectSpell(spell);
  };

  const spellDetails: Record<SpellType, { name: string; desc: string }> = {
    [SpellType.MAGIC_MISSILE]: { name: "Magic Missile", desc: "Basic fast projectile." },
    [SpellType.FIREBALL]: { name: "Fireball", desc: "Slower, AoE splash damage." },
    [SpellType.ICE_SHARD]: { name: "Ice Shard", desc: "Fires in a V-shape, slows enemies." },
    [SpellType.LIGHTNING]: { name: "Lightning", desc: "Fast, auto-targets nearest enemy." }
  };

  return (
    <div className="w-full h-screen bg-[#050508] text-slate-100 font-sans flex flex-col relative overflow-hidden">
      {/* Global Ambient Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-900/20 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-900/20 rounded-full blur-[120px] pointer-events-none"></div>

      {/* Top HUD: Stats & Score */}
      <div className="h-20 w-full flex justify-between items-center px-10 bg-gradient-to-b from-black/80 to-transparent z-20">
        <div className="flex flex-col">
          <span className="text-[10px] uppercase tracking-[0.3em] text-cyan-500 font-bold mb-1">Arcane Potency</span>
          <div className="flex gap-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className={`w-3 h-3 ${i < Math.min(level, 5) ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]' : 'bg-cyan-900'}`}></div>
            ))}
          </div>
        </div>
        
        <div className="text-center">
          <div className="text-4xl font-black text-white tracking-tighter italic drop-shadow-[0_0_15px_rgba(255,255,255,0.4)]">{score.toLocaleString()}</div>
          <div className="text-[10px] uppercase tracking-widest text-slate-500">Current Souls Reaped</div>
        </div>

        <div className="text-right">
          <div className="text-xs text-slate-400 font-mono">HIGH SCORE: <span className="text-yellow-500">{highScore.toLocaleString()}</span></div>
          <div className="text-xs text-slate-400 font-mono">LEVEL: <span className="text-white font-bold">{level}</span></div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex px-6 pb-6 gap-6 min-h-0">
        {/* Left Sidebar: Spell Stack */}
        <div className="w-56 flex flex-col gap-4">
          <div className="p-4 bg-white/5 border border-white/10 rounded-xl backdrop-blur-md">
            <h3 className="text-[10px] uppercase tracking-widest text-slate-400 mb-3">Active Grimoire</h3>
            <div className="space-y-3">
              {Object.values(SpellType).map((spell) => {
                 const count = activeSpells.filter(s => s === spell).length;
                 if (count === 0) return null;
                 return (
                   <div key={spell} className="flex items-center gap-3">
                     <div className="w-10 h-10 bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-cyan-300 text-xs font-bold">{count}x</div>
                     <div className="flex-1">
                       <div className="text-[11px] font-bold truncate">{spell.replace('_', ' ')}</div>
                       <div className="w-full h-1 bg-slate-800 mt-1"><div className="w-full h-full bg-cyan-400"></div></div>
                     </div>
                   </div>
                 );
              })}
              {activeSpells.length === 0 && (
                <div className="flex items-center gap-3 opacity-50">
                  <div className="w-10 h-10 bg-slate-500/20 border border-slate-400/50 flex items-center justify-center"></div>
                  <div className="flex-1">
                    <div className="text-[11px] font-bold italic">EMPTY SLOT</div>
                    <div className="w-full h-1 bg-slate-800 mt-1"></div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {coachMessage && gameState === GameState.GAME_OVER && (
          <div className="flex-1 bg-gradient-to-t from-red-950/20 to-transparent rounded-xl border border-red-900/30 p-4 relative overflow-hidden">
            <div className="absolute -bottom-4 -left-4 w-24 h-24 bg-red-600/10 rounded-full blur-2xl"></div>
            <h3 className="text-[10px] uppercase tracking-widest text-red-400 font-bold mb-2">AI Death Coach</h3>
            <p className="text-xs text-red-200/70 italic leading-relaxed">
              "{coachMessage}"
            </p>
            <div className="mt-4 pt-4 border-t border-red-900/40">
              <div className="text-[9px] text-red-400">THREAT ASSESSMENT</div>
              <div className="text-lg font-mono text-red-500">CRITICAL</div>
            </div>
          </div>
          )}
        </div>

        {/* Center: The Canvas Simulation */}
        <div className="flex-1 relative bg-[#080810] border-[4px] border-white/5 rounded-2xl shadow-2xl overflow-hidden flex items-center justify-center">
          {/* Grid Background */}
          <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle, #22d3ee 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>
          
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="block rounded-lg shadow-[0_0_40px_rgba(0,0,0,0.5)] z-10 bg-slate-900"
            style={{
               maxWidth: '100%',
               maxHeight: '100%',
               objectFit: 'contain'
            }}
          />

          {/* GAME OVERLAYS */}
          {gameState === GameState.START && (
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center rounded-lg z-20">
              <h1 className="text-5xl font-black mb-2 text-transparent bg-clip-text bg-gradient-to-br from-purple-400 to-cyan-400 drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">
                ARCANE SURVIVOR
              </h1>
              <p className="text-slate-400 mb-8 tracking-widest text-sm uppercase">The Void Hungers</p>
              <div className="flex flex-col gap-2 mb-8 text-center text-slate-300 text-sm max-w-sm bg-slate-900/50 p-4 rounded border border-slate-800 shadow-xl">
                 <p><strong>WASD / Arrows</strong> to Move</p>
                 <p>Auto-Attacks</p>
                 <p>Press <strong>X</strong> when Mana is 100 for NOVA</p>
              </div>
              <button
                onClick={startGame}
                className="px-8 py-3 bg-purple-600 hover:bg-purple-500 hover:scale-105 transition-all text-white font-bold rounded shadow-[0_0_20px_rgba(168,85,247,0.4)] cursor-pointer ring-1 ring-purple-400"
              >
                INITIATE RITUAL
              </button>
            </div>
          )}

          {gameState === GameState.LEVEL_UP && (
            <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center rounded-lg z-20">
              <h2 className="text-3xl font-bold mb-8 text-yellow-400 drop-shadow-[0_0_10px_rgba(250,204,21,0.5)]">CHOOSE A TOME</h2>
              <div className="flex gap-4">
                {spellChoices.map((spell, i) => (
                  <button
                    key={i}
                    onClick={() => selectLevelUpSpell(spell)}
                    className="w-48 p-6 bg-slate-900 border border-slate-700 hover:border-yellow-400 hover:-translate-y-2 transition-all rounded-xl text-left flex flex-col gap-2 group shadow-xl cursor-pointer"
                  >
                    <div className="font-bold text-lg text-purple-300 group-hover:text-purple-400">
                      {spellDetails[spell].name}
                    </div>
                    <div className="text-sm text-slate-400">
                      {spellDetails[spell].desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {gameState === GameState.GAME_OVER && (
            <div className="absolute inset-0 bg-red-950/90 backdrop-blur-md flex flex-col items-center justify-center rounded-lg z-20 p-8 text-center overflow-auto">
              <h2 className="text-6xl font-black mb-4 text-red-500 drop-shadow-[0_0_20px_rgba(239,68,68,0.8)] mt-auto">YOU DIED</h2>
              <div className="text-xl mb-2">Final Score: <span className="font-bold text-white">{score}</span></div>
              <div className="text-md text-red-300 mb-8 border-b border-red-900 pb-8 w-full max-w-md">Cause: {deathCause}</div>
              
              <div className="w-full max-w-md bg-slate-900/80 p-6 rounded-xl border border-red-900 shadow-2xl relative min-h-[140px] mb-8">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-red-900 px-4 py-1 text-xs font-bold rounded-full text-red-200">
                  AI DEATH COACH
                </div>
                {loadingCoach ? (
                  <div className="flex flex-col items-center justify-center h-full text-slate-400 pt-4">
                    <Loader2 className="w-6 h-6 animate-spin mb-2" />
                    <span className="animate-pulse">Consulting the Void...</span>
                  </div>
                ) : (
                  <p className="text-slate-300 italic pt-4 leading-relaxed font-serif">"{coachMessage}"</p>
                )}
              </div>

              <button
                onClick={startGame}
                className="mb-auto px-8 py-3 bg-red-700 hover:bg-red-600 hover:scale-105 transition-all text-white font-bold rounded shadow-[0_0_20px_rgba(239,68,68,0.4)] cursor-pointer ring-1 ring-red-400"
              >
                RESPAWN
              </button>
            </div>
          )}
        </div>

        {/* Right Sidebar: Resources */}
        <div className="w-56 flex flex-col gap-6">
          <div className="flex-1 flex flex-col items-center justify-end pb-8">
            {/* Mana Nova Core */}
            <div className="relative w-40 h-40 flex items-center justify-center">
              <svg className="w-full h-full rotate-[-90deg]">
                <circle cx="80" cy="80" r="70" fill="none" stroke="#1e293b" strokeWidth="8" />
                <circle 
                  cx="80" cy="80" r="70" fill="none" stroke="#a855f7" strokeWidth="8" 
                  strokeDasharray="440" 
                  strokeDashoffset={440 - (440 * (mana / MAX_MANA))} 
                  className="transition-all duration-300 drop-shadow-[0_0_8px_#a855f7]" 
                />
              </svg>
              <div className="absolute flex flex-col items-center text-center">
                <span className="text-[10px] text-purple-400 font-bold uppercase tracking-widest">Mana Core</span>
                <span className="text-3xl font-black text-white">{Math.floor((mana / MAX_MANA) * 100)}%</span>
                <span className="text-[8px] text-purple-300 animate-pulse mt-1">
                   {mana >= MAX_MANA ? 'READY FOR NOVA' : 'CHARGING'}
                </span>
              </div>
            </div>
          </div>

          <div className="p-4 bg-white/5 border border-white/10 rounded-xl">
            <h3 className="text-[10px] uppercase tracking-widest text-slate-400 mb-2">Legendary Modifiers</h3>
            <div className="flex flex-wrap gap-2">
              {orbiters > 0 && (
                <div className="w-8 h-8 rounded bg-pink-500/20 border border-pink-500/50 flex items-center justify-center text-pink-200 text-xs font-bold shadow-[0_0_10px_rgba(236,72,153,0.2)]">O <span className="text-[10px] ml-1">x{orbiters}</span></div>
              )}
              {orbiters === 0 && (
                <span className="text-xs text-slate-500 italic">None Active</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar: Status */}
      <div className="h-12 w-full bg-black/60 backdrop-blur-xl border-t border-white/5 px-10 flex items-center justify-between z-20 flex-shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
            <span className="text-[10px] font-mono text-slate-400 uppercase">Engine: Deterministic</span>
          </div>
          <div className="w-px h-4 bg-white/10"></div>
          <div className="text-[10px] font-mono text-slate-400 uppercase italic">Seed: #XF-992-ARCANUM</div>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="flex gap-1 items-center">
            <span className="text-[9px] text-slate-500 uppercase font-bold tracking-tighter">Press [X] For Nova</span>
            <kbd className="px-1.5 py-0.5 rounded bg-white/10 border border-white/20 text-[10px] text-white font-bold">X</kbd>
          </div>
        </div>
      </div>
    </div>
  );
}
