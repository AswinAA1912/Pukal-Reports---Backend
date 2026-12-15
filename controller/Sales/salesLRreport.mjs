import sql from 'mssql';
import { Division, isEqualNumber, ISOString, Subraction, toArray, toNumber } from '../../helper_functions.mjs';
import { servError, sentData } from '../../res.mjs';


export const getpaidDetails = async (req, res) => {
    try {
        const { fromDate, toDate } = req.query;
        const from = req.query?.fromDate ? ISOString(req.query?.fromDate) : ISOString();
        const to = req.query?.toDate ? ISOString(req.query?.toDate) : ISOString();
        const request = new sql.Request()
            .input('fromDate', sql.Date, from)
            .input('toDate', sql.Date, to)
            .execute('Sales_Invoice_Paid_List');

        const result = await request;

        sentData(res, result.recordset);
    } catch (e) {
        servError(e, res);
    }
}


