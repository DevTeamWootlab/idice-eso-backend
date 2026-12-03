import { checkCourseForTier, PRD_COURSES_BY_TIER, EDUCATION_LEVELS } from './skill-preference';

describe('Talent Development course catalogue', () => {
  it('accepts every listed course at its own tier at any hub', () => {
    for (const [tier, courses] of Object.entries(PRD_COURSES_BY_TIER)) {
      for (const course of courses) {
        expect(checkCourseForTier(tier, course, 'STANDARD')).toBeNull();
        expect(checkCourseForTier(tier, course, 'GAMING')).toBeNull();
      }
    }
  });

  it('offers the agreed courses at each level', () => {
    expect(PRD_COURSES_BY_TIER.FOUNDATIONAL).toEqual([
      'Software Development (Front-end & Back-end)',
      'Virtual Assistant',
      'Graphic Design',
      'Video Editing',
    ]);
    expect(PRD_COURSES_BY_TIER.INTERMEDIATE).toEqual([
      'Software Development (Front-end & Back-end)',
      'Data Analysis',
      'Cybersecurity',
      'UI/UX Design (User Interface and User Experience)',
      'Content Creation',
    ]);
    expect(PRD_COURSES_BY_TIER.ADVANCED).toEqual([
      'Software Development (Front-end & Back-end)',
      'Data Analysis',
      'Cybersecurity',
    ]);
  });

  it('rejects a course from another tier and retired courses', () => {
    expect(checkCourseForTier('FOUNDATIONAL', 'Data Analysis', 'STANDARD')).toMatch(/not one of the Foundational courses/);
    expect(checkCourseForTier('ADVANCED', 'Video Editing', 'STANDARD')).toMatch(/not one of the Advanced courses/);
    expect(checkCourseForTier('FOUNDATIONAL', 'Game Development Fundamentals', 'GAMING')).toMatch(/not one of the Foundational courses/);
  });

  it('rejects an unknown tier', () => {
    expect(checkCourseForTier('EXPERT', 'Data Analysis')).toMatch(/Unknown course level/);
  });

  it('includes Primary education', () => {
    expect(EDUCATION_LEVELS[0]).toBe('Primary');
  });
});
