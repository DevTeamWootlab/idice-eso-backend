import { EntityManager } from 'typeorm';
import { Course } from '@modules/training/entities/course.entity';
import { TALENT_COURSES } from './talent-courses';

export async function seedCourses(manager: EntityManager): Promise<void> {
  const repository = manager.getRepository(Course);
  const activeKeys = new Set(TALENT_COURSES.map(([title, tier]) => `${title}|${tier}`));

  for (const [title, tier, durationWeeks] of TALENT_COURSES) {
    await repository.upsert({ title, tier, durationWeeks, isActive: true }, ['title', 'tier']);
  }
  const existing = await repository.find();
  for (const course of existing) {
    if (course.isActive && !activeKeys.has(`${course.title}|${course.tier}`)) {
      await repository.update({ id: course.id }, { isActive: false });
    }
  }
}
