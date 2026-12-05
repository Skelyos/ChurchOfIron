import { GAMES, MaterialRequirement } from '../../models/planner.model';
import { ExperienceCharacter } from '../../data/character-experience';
import { ConversionAction, ConversionStep } from '../../services/material-conversion';

export interface MaterialFilterOption {
  value: string;
  name: string;
  kind: 'character' | 'weapon';
  id: string;
}

export interface MaterialGroup {
  game: (typeof GAMES)[number];
  sections: MaterialSection[];
}

export interface MaterialSection {
  id: string;
  label: string;
  rows: MaterialRow[];
}

export interface MaterialRow extends MaterialRequirement {
  characters: ExperienceCharacter[];
  breakdown?: { sectionId: string; sectionLabel: string; required: number }[];
  conversionSteps?: ConversionStep[];
  conversionActions?: ConversionAction[];
  conversionCharacters?: string[];
}

