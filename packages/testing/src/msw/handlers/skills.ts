import { http, HttpResponse } from 'msw';
import { SKILLS_RAW_BASE_URL } from '@spotify-confidence/shared-kernel';

export const skillsHandlers = [
  http.get(`${SKILLS_RAW_BASE_URL}/:skill/SKILL.md`, (info) =>
    HttpResponse.text(`# ${info.params['skill']}\nTest skill content`),
  ),
];
