-- Standard lists every school needs (not demo data): Help Centre categories and achievement types.

insert into public.support_categories (code, name, is_safeguarding, allows_anonymous, sort_order) values
  ('technical',        '{"en":"Technical problem","uz":"Texnik muammo","ru":"Техническая проблема"}', false, false, 1),
  ('account',          '{"en":"Account problem","uz":"Hisob bilan muammo","ru":"Проблема с аккаунтом"}', false, false, 2),
  ('marks',            '{"en":"Question about a mark","uz":"Baho bo''yicha savol","ru":"Вопрос об оценке"}', false, false, 3),
  ('homework',         '{"en":"Missing homework","uz":"Uy vazifasi topilmadi","ru":"Не найдено домашнее задание"}', false, false, 4),
  ('explanation',      '{"en":"Ask a teacher to explain","uz":"O''qituvchidan tushuntirish so''rash","ru":"Попросить объяснение"}', false, false, 5),
  ('academic_support', '{"en":"Academic support","uz":"O''quv yordami","ru":"Учебная поддержка"}', false, false, 6),
  ('extra_lessons',    '{"en":"Additional lessons","uz":"Qo''shimcha darslar","ru":"Дополнительные занятия"}', false, false, 7),
  ('timetable',        '{"en":"Timetable problem","uz":"Dars jadvali muammosi","ru":"Проблема с расписанием"}', false, false, 8),
  ('facilities',       '{"en":"School facilities","uz":"Maktab jihozlari","ru":"Школьное оборудование"}', false, false, 9),
  ('administrative',   '{"en":"Administrative question","uz":"Ma''muriy savol","ru":"Административный вопрос"}', false, false, 10),
  ('meeting',          '{"en":"Request a meeting","uz":"Uchrashuv so''rash","ru":"Запросить встречу"}', false, false, 11),
  ('suggestion',       '{"en":"Suggestion","uz":"Taklif","ru":"Предложение"}', false, false, 12),
  ('safeguarding',     '{"en":"Bullying or safety concern","uz":"Bezorilik yoki xavfsizlik","ru":"Травля или безопасность"}', true, true, 13),
  ('wellbeing',        '{"en":"Talk to a trusted adult","uz":"Ishonchli kattalar bilan gaplashish","ru":"Поговорить со взрослым"}', true, false, 14)
on conflict (code) do nothing;

insert into public.achievements (code, name, icon) values
  ('excellent_attendance', '{"en":"Excellent Attendance","uz":"A''lo davomat","ru":"Отличная посещаемость"}', 'calendar-check'),
  ('math_excellence',      '{"en":"Mathematics Excellence","uz":"Matematikada a''lochi","ru":"Отличник по математике"}', 'sigma'),
  ('reading',              '{"en":"Reading Achievement","uz":"Kitobxon","ru":"Достижения в чтении"}', 'book-open'),
  ('improvement',          '{"en":"Academic Improvement","uz":"O''zlashtirishda o''sish","ru":"Рост успеваемости"}', 'trending-up'),
  ('outstanding',          '{"en":"Outstanding Student","uz":"Namunali o''quvchi","ru":"Образцовый ученик"}', 'star'),
  ('competition',          '{"en":"Competition Winner","uz":"Tanlov g''olibi","ru":"Победитель конкурса"}', 'trophy'),
  ('homework_streak',      '{"en":"Consistent Homework","uz":"Uy vazifalarini muntazam bajarish","ru":"Регулярное выполнение ДЗ"}', 'check-check'),
  ('creative',             '{"en":"Creative Thinking","uz":"Ijodiy fikrlash","ru":"Творческое мышление"}', 'lightbulb'),
  ('science',              '{"en":"Science Achievement","uz":"Tabiiy fanlarda yutuq","ru":"Достижения в науках"}', 'flask-conical')
on conflict (code) do nothing;
