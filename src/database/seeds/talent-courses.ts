import { TrainingTier } from '../../common/enums/beneficiary.enum';

export const TALENT_COURSES: ReadonlyArray<readonly [string, TrainingTier, number]> = [
  ['Software Development (Front-end & Back-end)', TrainingTier.FOUNDATIONAL, 8],
  ['Virtual Assistant', TrainingTier.FOUNDATIONAL, 8],
  ['Graphic Design', TrainingTier.FOUNDATIONAL, 8],
  ['Video Editing', TrainingTier.FOUNDATIONAL, 8],
  ['Software Development (Front-end & Back-end)', TrainingTier.INTERMEDIATE, 12],
  ['Data Analysis', TrainingTier.INTERMEDIATE, 12],
  ['Cybersecurity', TrainingTier.INTERMEDIATE, 12],
  ['UI/UX Design (User Interface and User Experience)', TrainingTier.INTERMEDIATE, 12],
  ['Content Creation', TrainingTier.INTERMEDIATE, 12],
  ['Software Development (Front-end & Back-end)', TrainingTier.ADVANCED, 20],
  ['Data Analysis', TrainingTier.ADVANCED, 20],
  ['Cybersecurity', TrainingTier.ADVANCED, 20],
];
