import type { SkillId } from './schema';

export interface Skill {
  id: SkillId;
  name: string;
  prerequisites: SkillId[];
}

export const SKILLS: Skill[] = [
  { id: 'basics', name: '電気の基礎', prerequisites: [] },
  { id: 'math', name: '数学的説明', prerequisites: [] },
  { id: 'dc', name: '直流回路解析', prerequisites: ['basics'] },
  { id: 'measurement', name: '計測', prerequisites: ['basics'] },
  { id: 'transient', name: '過渡解析', prerequisites: ['dc', 'math'] },
  { id: 'ac', name: '交流回路解析', prerequisites: ['transient'] },
  { id: 'em', name: '電磁気学', prerequisites: ['basics', 'math'] },
  { id: 'semiconductor', name: '半導体', prerequisites: ['dc', 'em'] },
  { id: 'analog', name: 'アナログ回路', prerequisites: ['ac', 'semiconductor'] },
  { id: 'digital', name: 'デジタル回路', prerequisites: ['dc'] },
  { id: 'signal', name: '信号処理', prerequisites: ['ac', 'math'] },
  { id: 'machines', name: '電気機器', prerequisites: ['transient', 'em'] },
  { id: 'power', name: 'パワーエレクトロニクス', prerequisites: ['transient', 'semiconductor'] },
  { id: 'control', name: '制御', prerequisites: ['transient', 'math'] },
  { id: 'embedded', name: '組込み', prerequisites: ['digital'] },
  { id: 'design', name: 'システム設計', prerequisites: ['dc'] },
  { id: 'diagnosis', name: '故障診断', prerequisites: ['dc', 'measurement'] },
];
