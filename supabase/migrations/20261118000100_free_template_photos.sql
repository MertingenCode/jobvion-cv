update public.cv_templates
set supports_photo = true
where id in ('essential', 'compact', 'executive') and tier = 'free';
