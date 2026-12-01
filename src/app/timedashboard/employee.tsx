"use client";
import React, { lazy, Suspense } from "react";

import axios from "axios";
import moment from "moment";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import Spinner from "@/components/Spinner";
import { EmployeeWorkHour } from "@/components/ClocksEmployee/columns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const ClocksEmployee = lazy(() =>
  import("@/components/ClocksEmployee/ClocksEmployee").then((module) => ({ default: module.default }))
);

export const Employee = () => {
  const [employeeId, setEmployeeId] = useState<string>();
  const [historyError, setHistoryError] = useState(false);
  const [time, setTime] = useState(moment());
  const [workHours, setWorkHours] = useState<EmployeeWorkHour[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const timerId = setInterval(() => {
      setTime(moment());
    }, 1000);

    return () => clearInterval(timerId);
  }, []);

  const hours = time.hours();
  const minutes = time.minutes();
  const seconds = time.seconds();

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const fetchWorkHours = async () => {
      try {
        const { data } = await axios.get("/api/employees/work-hours/me", {
          params: {
            startDate: moment().subtract(3, "months").format("YYYY-MM-DD"),
            endDate: moment().format("YYYY-MM-DD")
          },
          signal: controller.signal
        });
        setEmployeeId(String(data.employeeId));
        setWorkHours(data.hours.slice().reverse());
        setHistoryError(false);
      } catch {
        if (!controller.signal.aborted) setHistoryError(true);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          timer = setTimeout(fetchWorkHours, 10000);
        }
      }
    };

    fetchWorkHours();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  async function timeClick() {
    await axios.post("/api/employees/work-hours", {});
  }
  return (
    <>
      {isLoading && (
        <div className="fullscreen-spinner">
          <Spinner visible={true} color="default" message="Loading Page..." />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-8">
        <div className="grid gap-4 md:gap-8 lg:grid-cols-2 xl:grid-cols-3">
          <Card className="xl:col-span-2" x-chunk="dashboard-01-chunk-4">
            <CardHeader className="flex flex-row items-center">
              <div className="grid gap-2">
                <CardTitle>Seus pontos batidos</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <Suspense fallback={<div>Loading...</div>}>
                {historyError && <p role="alert">Falha ao atualizar o histórico de ponto.</p>}
                <ClocksEmployee data={workHours} id={employeeId} />
              </Suspense>
            </CardContent>
          </Card>
          <Card className="self-start" x-chunk="dashboard-01-chunk-5">
            <CardHeader>
              <CardTitle>Ponto Online</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-5">
                <div className="w-full flex justify-center gap-2">
                  <p className="text-2xl text-[#2563eb] font-bold">{hours}h</p>
                  <p className="text-2xl text-black font-bold">:</p>
                  <p className="text-2xl text-[#2563eb] font-bold">{minutes}m</p>
                  <p className="text-2xl text-black font-bold">:</p>
                  <p className="text-2xl text-[#2563eb] font-bold">{seconds}s</p>
                </div>
              </div>
              <Separator className="my-4" />
              <div className="w-full flex justify-center">
                <Button className="w-3/4" variant="outline" onClick={() => timeClick()}>
                  Bater ponto
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
};
