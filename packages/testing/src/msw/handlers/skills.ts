import { http, HttpResponse } from 'msw';
import { SKILLS_RAW_BASE_URL } from '@spotify-confidence/shared-kernel';
import { skillMarkdown } from '../../internal/responses.js';

export const skillsHandlers = [
  http.get(`${SKILLS_RAW_BASE_URL}/:skill/SKILL.md`, (info) =>
    HttpResponse.text(skillMarkdown(String(info.params['skill']))),
  ),
];
