export const environment = {
  production: true,
  n8nWebhookUrl: 'https://n8n.zapsign.com.br/webhook/d4d32508-4178-4d90-bfe9-c3f6c5889bfc', // Production URL
  n8nChatWebhookUrl: 'https://n8n.zapsign.com.br/webhook/chat-ia-tips', // Production URL
  n8nTelegramWebhookUrl: 'https://n8n.zapsign.com.br/webhook/truface-upload',// production
  n8nLensWebhookUrl: 'https://n8n.zapsign.com.br/webhook/desbloqueo-acc-id',
  n8nContadorTipsUrl: 'https://n8n.zapsign.com.br/webhook/contador-tips',
  n8nTareaFinalizadaUrl: 'https://n8n.zapsign.com.br/webhook/tarea-finalizada',
  n8nBuscarTipsUrl: 'https://n8n.zapsign.com.br/webhook/buscar_tips',
  n8nPromigasListoUrl: 'https://n8n.zapsign.com.br/webhook/promigas-listo',
  supabase: {
    url: 'https://zoyfudgcghnlipujxhgr.supabase.co',
    key: 'sb_publishable_4mvbxmVc62d7TGg2XUwocw_8kIxFfXt'
  },
  // Proyecto "Chat AI tips" (tabla calendario_turnos)
  supabaseTurnos: {
    url: 'https://qvwhuuftibhjjnyfpzgn.supabase.co',
    key: 'sb_publishable_LdGXxey_vaqaIwVnxs3NUQ_NsY4LEYe'
  }
};
