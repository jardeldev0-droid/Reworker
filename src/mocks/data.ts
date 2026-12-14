import type {Category,Professional,ServiceRequest,Conversation,Message} from '../types';
export const categories:Category[]=['Encanador','Eletricista','Pedreiro','Pintor','Diarista','Montador de móveis','Técnico de informática'].map((name,i)=>({id:String(i),name,description:'Serviços residenciais especializados'}));
export const caruaru: [number, number] = [-8.284, -35.97]
// Posições fictícias, em latitude e longitude.
const positions: [number, number][] = [
  [-8.275, -35.976], [-8.288, -35.956], [-8.301, -35.964],
  [-8.283, -35.992], [-8.263, -35.956], [-8.309, -35.984], [-8.259, -35.991],
]
export const professionals:Professional[]=['Rafael Souza','Camila Alves','Bruno Martins','Eduardo Lima','Marina Costa','Paulo Santos','Ana Ribeiro'].map((name,i)=>({id:String(i),name,categoryId:String(i),description:'Atendimento residencial em Caruaru, PE',position:positions[i],distance:1.2+i*.4,portrait:i,reviewCount:[127,98,64,112,86,72,105][i],rating:4.5+(i%5)*.1,available:i%3!==2}));
export const requests:ServiceRequest[]=[{id:'1',professionalId:'0',title:'Reparo de vazamento',status:'in_progress',date:'14 dez, 10:24'},{id:'2',professionalId:'1',title:'Instalação de tomada',status:'completed',date:'12 dez, 15:40'}];
export const conversations:Conversation[]=professionals.map(p=>({id:p.id,professionalId:p.id}));
export const messages:Message[]=[{id:'1',conversationId:'0',text:'Como posso ajudar?',outgoing:false},{id:'2',conversationId:'0',text:'Olá!',outgoing:true}];
