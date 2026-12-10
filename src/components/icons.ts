import { Code, Terminal, Laptop, Monitor, Database, GitBranch, Braces, Cpu, Book, BookOpen, GraduationCap, Brain, Calculator, Pencil, NotebookPen, Dumbbell, Activity, Bike, Footprints, HeartPulse, Target, Lightbulb, Music, Camera, Languages, Coffee, Leaf, Moon, Clock, Briefcase, Trophy, Flame, Star, CircleCheck } from 'lucide-react'
export const CATEGORIES = {
  Development: { Code, Terminal, Laptop, Monitor, Database, GitBranch, Braces, Cpu },
  Education: { Book, BookOpen, GraduationCap, Brain, Calculator, Pencil, NotebookPen },
  Fitness: { Dumbbell, Activity, Bike, Footprints, HeartPulse },
  Personal: { Target, Lightbulb, Music, Camera, Languages, Coffee, Leaf, Moon, Clock },
  Other: { Briefcase, Trophy, Flame, Star, CircleCheck },
}
const ALL: Record<string, typeof Target> = Object.assign({}, ...Object.values(CATEGORIES))
export const iconFor = (name: string) => ALL[name] ?? Target
