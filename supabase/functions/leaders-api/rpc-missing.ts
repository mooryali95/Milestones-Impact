// هل خطأ db.rpc غيابُ الدالة (ترحيل لم يُطبَّق)؟ PostgREST يرد PGRST202، وPostgreSQL يرد 42883 (undefined_function).
// ما سواهما خطأ حقيقي يُرمى لا يُبتلع
export const missingFunction = (e: any) => !!e && (e.code === 'PGRST202' || e.code === '42883'
  || /^Could not find the function |^function \S+ does not exist/.test(String(e.message || '')));
