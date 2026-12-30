import {
  Activity,
  Award,
  Bike,
  BookOpen,
  Brain,
  Check,
  Coffee,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  Leaf,
  Moon,
  Pill,
  Scale,
  Smile,
  Sparkles,
  Sun,
  Target,
  Timer,
  Utensils,
  Zap,
} from 'lucide-react';

export const HABIT_ICON_OPTIONS = [
  { key: 'check', label: 'Check', Icon: Check },
  { key: 'dumbbell', label: 'Gym', Icon: Dumbbell },
  { key: 'activity', label: 'Activity', Icon: Activity },
  { key: 'footprints', label: 'Run / Walk', Icon: Footprints },
  { key: 'bike', label: 'Cardio', Icon: Bike },
  { key: 'flame', label: 'Calories', Icon: Flame },
  { key: 'utensils', label: 'Nutrition', Icon: Utensils },
  { key: 'droplets', label: 'Water', Icon: Droplets },
  { key: 'pill', label: 'Supplements', Icon: Pill },
  { key: 'moon', label: 'Sleep', Icon: Moon },
  { key: 'sun', label: 'Morning', Icon: Sun },
  { key: 'heart', label: 'Health', Icon: Heart },
  { key: 'brain', label: 'Mindset', Icon: Brain },
  { key: 'book', label: 'Read', Icon: BookOpen },
  { key: 'leaf', label: 'Greens', Icon: Leaf },
  { key: 'coffee', label: 'Routine', Icon: Coffee },
  { key: 'timer', label: 'Timer', Icon: Timer },
  { key: 'scale', label: 'Weight', Icon: Scale },
  { key: 'target', label: 'Target', Icon: Target },
  { key: 'zap', label: 'Energy', Icon: Zap },
  { key: 'smile', label: 'Mood', Icon: Smile },
  { key: 'sparkles', label: 'Habit', Icon: Sparkles },
  { key: 'award', label: 'Goal', Icon: Award },
] as const;

export const HABIT_COLOR_PRESETS = [
  '#2563eb', // Blue
  '#10b981', // Emerald
  '#0ea5e9', // Sky
  '#6366f1', // Indigo
  '#8b5cf6', // Violet
  '#f59e0b', // Amber
  '#f97316', // Orange
  '#ef4444', // Red
  '#ec4899', // Pink
  '#64748b', // Slate
] as const;

export function HabitIcon({
  iconKey,
  className = 'w-4 h-4',
  color,
}: {
  iconKey?: string;
  className?: string;
  color?: string;
}) {
  const found = HABIT_ICON_OPTIONS.find((item) => item.key === iconKey) ?? HABIT_ICON_OPTIONS[0];
  const IconComp = found.Icon;
  return <IconComp className={className} style={color ? { color } : undefined} />;
}
