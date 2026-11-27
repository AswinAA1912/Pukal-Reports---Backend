CREATE function [dbo].[Avg_Live_Sales_Fn_6](@Fromdate varchar(150),@To_date varchar(150))
returns table as return

--declare @Fromdate varchar(150)
--declare @To_date varchar(150)
--set @Fromdate='2024/08/01'
--set @To_date='2024/08/21'

select A.Product_Id as Stock_Id,A.Product_Name as Item_Name,
  COALESCE(A.Bill_Qty , '0') as Bill_Qty,
  COALESCE(C.M1_Avg_Qty , '0') as M1_Avg_Qty,
  COALESCE(C.M2_Avg_Qty , '0') as M2_Avg_Qty,
   COALESCE(C.M3_Avg_Qty , '0') as M3_Avg_Qty,
      COALESCE(C.M6_Avg_Qty , '0') as M6_Avg_Qty,
	        COALESCE(C.M9_Avg_Qty , '0') as M9_Avg_Qty,
				        COALESCE(C.Y_Avg_Qty , '0') as One_Year_AVG_Qty,
A.Product_Id
 from Avg_Live_Sales_Fn_5(@Fromdate,@To_date)A left Join tbl_Stock_Item_Avg C
 on  C.Stock_Id=A.Product_Id 
