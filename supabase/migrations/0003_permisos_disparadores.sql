-- Las funciones de disparadores no se llaman desde la API.
revoke execute on function public.reset_consents(), public.tx_audit(), public.tx_guard() from public, anon, authenticated;
