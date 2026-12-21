begin;
alter table app.users alter column adult_confirmed_at drop not null;
commit;
