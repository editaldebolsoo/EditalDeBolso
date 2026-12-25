-- Use apenas se a V4 já estiver instalada. Para instalação nova use setup.sql.
begin;
alter table public.products add column if not exists exam_role text not null default '' check(length(exam_role)<=120), add column if not exists exam_board text not null default '' check(length(exam_board)<=100), add column if not exists question_count integer check(question_count between 1 and 10000), add column if not exists includes_text text not null default '' check(length(includes_text)<=2000);
commit;
