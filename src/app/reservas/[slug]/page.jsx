import Booking from '../booking';
import '../online.css';
export const metadata={title:'Reservas online',robots:{index:false},referrer:'same-origin'};
export default async function Page({params}){return <Booking slug={(await params).slug}/>}
