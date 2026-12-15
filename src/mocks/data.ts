import type {Category,Professional,ServiceRequest,Conversation,Message} from '../types';
export const categories:Category[]=['Encanador','Eletricista','Pedreiro','Pintor','Diarista','Montador de móveis','Técnico de informática'].map((name,i)=>({id:String(i),name,description:'Serviços residenciais especializados'}));
// Identidades usadas apenas pelas conversas e solicitações demonstrativas.
export const professionals:Pick<Professional, 'id' | 'name' | 'categoryId'>[]=['Rafael Souza','Camila Alves','Bruno Martins','Eduardo Lima','Marina Costa','Paulo Santos','Ana Ribeiro'].map((name,i)=>({id:String(i),name,categoryId:String(i)}));
export const requests:ServiceRequest[]=[{id:'1',professionalId:'0',title:'Reparo de vazamento',status:'in_progress',date:'14 dez, 10:24'},{id:'2',professionalId:'1',title:'Instalação de tomada',status:'completed',date:'12 dez, 15:40'}];
export const conversations:Conversation[]=professionals.map(p=>({id:p.id,professionalId:p.id}));
export const messages:Message[]=[{id:'1',conversationId:'0',text:'Como posso ajudar?',outgoing:false},{id:'2',conversationId:'0',text:'Olá!',outgoing:true}];
