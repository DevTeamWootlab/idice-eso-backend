export const SOFTWARE_DEVELOPMENT = 'Software Development (Front-end & Back-end)';
export const UI_UX_DESIGN = 'UI/UX Design (User Interface and User Experience)';

export const PRD_COURSES_BY_TIER: Record<string, string[]> = {
  FOUNDATIONAL: [SOFTWARE_DEVELOPMENT, 'Virtual Assistant', 'Graphic Design', 'Video Editing'],
  INTERMEDIATE: [SOFTWARE_DEVELOPMENT, 'Data Analysis', 'Cybersecurity', UI_UX_DESIGN, 'Content Creation'],
  ADVANCED: [SOFTWARE_DEVELOPMENT, 'Data Analysis', 'Cybersecurity'],
};

export const COURSE_HUB_RESTRICTIONS: Record<string, { hubType: string; institution: string }> = {};

export const DEVICE_ACCESS_OPTIONS = ['OWN', 'SHARED', 'NONE'];

export const EDUCATION_LEVELS = ['Primary', 'Secondary / SSCE', 'OND', 'HND', 'BSc/BA', 'Postgraduate', 'Non-formal / Self-taught'];

const TIER_NAMES: Record<string, string> = {
  FOUNDATIONAL: 'Foundational',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
};

export function checkCourseForTier(skillTier: string, course: string, hubType?: string | null): string | null {
  const courses = PRD_COURSES_BY_TIER[skillTier];
  if (!courses) return `Unknown course level "${skillTier}".`;
  if (!courses.includes(course)) {
    return `"${course}" is not one of the ${TIER_NAMES[skillTier]} courses. Choose one of: ${courses.join('; ')}.`;
  }
  const restriction = COURSE_HUB_RESTRICTIONS[course];
  if (restriction && hubType && hubType.toUpperCase() !== restriction.hubType) {
    return `${course} is only offered at ${restriction.institution}. Choose another course or that Centre of Excellence.`;
  }
  return null;
}
