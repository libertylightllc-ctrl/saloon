import { meantEmail } from './emailTypo';

it.each([
  ['mona@gami.com', 'mona@gmail.com'],
  ['mona@gmial.com', 'mona@gmail.com'],
  ['mona@gmai.com', 'mona@gmail.com'],
  ['Mona@Gmail.con ', 'mona@gmail.com'],
  ['mona@gmail', 'mona@gmail.com'],
  ['mona@hotmal.com', 'mona@hotmail.com'],
  ['mona@yaho.com', 'mona@yahoo.com'],
  ['mona@outlok.com', 'mona@outlook.com'],
  ['mona@iclod.com', 'mona@icloud.com'],
  ['mona@live.con', 'mona@live.com'],
])('%s looks like %s', (typed, meant) => expect(meantEmail(typed)).toBe(meant));

it.each([
  'mona@gmail.com', 'mona@mail.com', 'mona@email.com', 'mona@ymail.com', 'mona@gmx.com', 'mona@yahoo.co.in', 'mona@hotmail.fr', 'mona@outlook.sa',
  'info@saloqo.com', 'owner@glowstudio.ae', 'owner@salon.com', 'owner@lime.com', 'mona', '@gmail.com', '',
])('%s is left alone', (typed) => expect(meantEmail(typed)).toBeNull());
