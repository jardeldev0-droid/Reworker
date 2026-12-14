import type {Category,Professional,ServiceRequest,Conversation,Message} from '../types';
export const categories:Category[]=['Encanador','Eletricista','Pedreiro','Pintor','Faxineiro','Montador de móveis','Técnico de manutenção'].map((name,i)=>({id:String(i),name,description:'Serviços residenciais especializados'}));
export const professionals:Professional[]=['Rafael Souza','Camila Alves','Bruno Martins','Eduardo Lima','Marina Costa','Paulo Santos','Ana Ribeiro'].map((name,i)=>({id:String(i),name,categoryId:String(i),description:'Atendimento residencial em Caruaru, PE',distance:1.2+i*.4,rating:4.5+(i%5)*.1,available:i%3!==2}));
export const requests:ServiceRequest[]=[{id:'1',professionalId:'0',title:'Reparo de vazamento',status:'in_progress',date:'14/12'},{id:'2',professionalId:'1',title:'Instalação de tomada',status:'completed',date:'12/12'}];
export const conversations:Conversation[]=professionals.slice(0,4).map(p=>({id:p.id,professionalId:p.id}));
export const messages:Message[]=[{id:'1',conversationId:'0',text:'Como posso ajudar?',outgoing:false},{id:'2',conversationId:'0',text:'Olá!',outgoing:true}];
