import axios from "axios";
import { getBaseURL } from "../config/portalBaseURL";

export interface TripArrivalDetail {
    ST_Inv_Id?: number | string;
    Trip_Id?: number | string;
    Branch_Id?: number;
    Journal_no?: string;
    Stock_Journal_date?: string;
    Month_No?: number;
    Invoice_Month?: string;
    Invoice_Year?: number;
    Month_Year?: string;
    Bill_type?: string;
    Stock_Journal_Voucher_type?: string;
    Invoice_no?: string;
    Narration?: string;
    [key: string]: any;
}

export interface TripArrivalStaffDetail {
    Trip_Id?: number | string;
    Cost_Center_Type_Id?: number | string;
    Cost_Center_Name?: string;
    Cost_Category?: string;
    Alias_Name?: string;
    [key: string]: any;
}

export interface TripArrivalResponseData {
    details: TripArrivalDetail[];
    staffDetails: TripArrivalStaffDetail[];
}

export interface ArrivalEntryItem {
    Arr_Id?: number | string;
    Arrival_Date?: string;
    Batch_No?: string;
    From_Location?: number | string;
    To_Location?: number | string;
    FromLocation?: string;
    ToLocation?: string;
    Concern?: string;
    BillNo?: string;
    BatchLocation?: string;
    Product_Id?: number | string;
    Product_Name?: string;
    Stock_Group?: string;
    QTY?: number;
    KGS?: number;
    Unit_Id?: number;
    Units?: string;
    Gst_Rate?: number;
    Taxable_Value?: number;
    Total_Value?: number;
    Arrival_Id?: number | string;
    Trip_Id?: number | string;
    TR_INV_ID?: string;
    Trip_Date?: string;
    Vehicle_No?: string;
    TripStatus?: string;
    Narration?: string;
    Bill_Type?: string;
    Voucher_Type?: string;
    PO_Id?: number | string | null;
    Order_Id?: number | string | null;
    PO_No?: string | null;
    PO_Date?: string | null;
    PIN_Id?: number | string | null;
    Pin_Id?: number | string | null;
    Trans_Id?: number | string | null;
    PIN_Ids?: string | null;
    Purchase_Inv_No?: string | null;
    Purchase_Inv_Nos?: string | null;
    Ref_Po_Inv_No?: string | null;
    Purchase_Inv_Date?: string | null;
    Purchase_Inv_Amount?: number | string | null;
    Payment_Inv_No?: string | null;
    Payment_Inv_Nos?: string | null;
    Paid_Amount?: number | string | null;
    invoiceDetails?: any[];
    paymentDetails?: any[];
    ConvertedAsOrder?: number;
    ConvertedAsInvoice?: number;
    isCancelledTrip?: number;
    [key: string]: any;
}

export const TripArrivalService = {
    getArrivalEntries: (params?: { Fromdate?: string; Todate?: string; [key: string]: any }) =>
        axios.get<{ success: boolean; data: ArrivalEntryItem[]; message?: string }>(
            `${getBaseURL()}api/masters/arrival`,
            { params }
        ),
    getTripArrivalList: (tripId: string | number) =>
        axios.get<{ success: boolean; data: TripArrivalResponseData; message?: string }>(
            `${getBaseURL()}api/reports/externalAPI/ReportingOnlineTripArrivalList`,
            { params: { Trip_Id: tripId } }
        ),
};