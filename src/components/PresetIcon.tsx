import type { PresetId } from '../presets'

// RePoE (PoE 2), Art/2DItems/Gems/UncutSkillGem и Maps/EndgameMaps/EndgameMap{1,6,16}.
const items: Record<PresetId, string> = {
  leveling: 'uncut-skill-gem',
  soft: 'waystone-t1',
  balanced: 'waystone-t6',
  strict: 'waystone-t16',
}

export function PresetIcon({ id }: { id: PresetId }) {
  return <img className="preset-icon" src={`/presets/${items[id]}.webp`} width="64" height="64" alt="" draggable={false} />
}
