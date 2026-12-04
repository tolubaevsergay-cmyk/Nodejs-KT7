const soap = require('soap');
const wsdl = 'http://localhost:8000/proxy?wsdl';

soap.createClient(wsdl, (err, client) => {
	if(err) {
        console.log("У нас проблемы: ", err);
        return;
    }
 
 	client.getValutes(null, (err, result) => {
    if (err) {
        console.log("Ошибка при вызове метода: ", err);
        return;
    }
    console.log(result);
    });
    client.getValute({ fromDate: '2023-03-01', toDate: '2023-03-15', valuteCode: 'R01010' }, (err, result) => {
    if (err) {
        console.log("Ошибка при вызове метода: ", err);
        return;
    }
    console.log(result);
})
});
