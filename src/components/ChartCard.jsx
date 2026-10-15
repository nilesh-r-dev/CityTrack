import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";
import { cn } from "@/lib/utils";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
);

/** Renders a single Chart.js chart from backend series data. */
export function ChartCard({ title, type, data, className }) {
  const chartData = {
    labels: data.map((d) => d.label),
    datasets: [
      {
        label: title,
        data: data.map((d) => d.value),
        borderColor: "#5ec8ea",
        backgroundColor: type === "bar" ? "rgba(94,200,234,0.35)" : "rgba(94,200,234,0.14)",
        fill: type === "line",
        tension: 0.35,
        borderRadius: 3,
        borderWidth: 2,
        pointRadius: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: {
        ticks: { color: "#8fa1bd", font: { family: "JetBrains Mono", size: 10 } },
        grid: { color: "rgba(143,161,189,0.10)" },
        border: { color: "rgba(143,161,189,0.18)" },
      },
      y: {
        ticks: { color: "#8fa1bd", font: { family: "JetBrains Mono", size: 10 } },
        grid: { color: "rgba(143,161,189,0.10)" },
        border: { color: "rgba(143,161,189,0.18)" },
      },
    },
  };

  return (
    <section className={cn("glass-panel overflow-hidden", className)}>
      <div className="panel-head">
        <h2 className="data-label">{title}</h2>
        <span className="font-mono text-[10px] text-muted-foreground/70">
          {data.length} points
        </span>
      </div>
      <div className="h-60 p-3">
        {type === "bar" ? (
          <Bar data={chartData} options={options} />
        ) : (
          <Line data={chartData} options={options} />
        )}
      </div>
    </section>
  );
}

export default ChartCard;
