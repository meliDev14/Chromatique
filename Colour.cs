using System.Globalization;

static class Colour {
    static readonly (string Name, string Hex)[] Paints = [("Titanium white", "#F7F4E9"), ("Primary yellow", "#F1C40F"), ("Primary red", "#D52B34"), ("Ultramarine blue", "#253BA1"), ("Mars black", "#282728")];
    static readonly double[][] Pigment = Paints.Select(p => { TryHex(p.Hex,out var c); return new[]{Ks(c.R),Ks(c.G),Ks(c.B)}; }).ToArray();
    public readonly record struct Rgb(double R, double G, double B);
    public static bool TryHex(string? text, out Rgb rgb) { rgb=default; if(text is null || text.Length!=7 || text[0]!='#' || !int.TryParse(text.AsSpan(1), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var n)) return false; rgb=new((n>>16)&255,(n>>8)&255,n&255); return true; }
    static string Hex(Rgb c) => $"#{(int)Math.Clamp(Math.Round(c.R),0,255):X2}{(int)Math.Clamp(Math.Round(c.G),0,255):X2}{(int)Math.Clamp(Math.Round(c.B),0,255):X2}";
    static double ToLinear(double x) { x/=255; return x<=0.04045?x/12.92:Math.Pow((x+0.055)/1.055,2.4); }
    static double ToSrgb(double x) => 255*(x<=0.0031308?12.92*x:1.055*Math.Pow(x,1/2.4)-0.055);
    static double Ks(double value) { var r=Math.Clamp(ToLinear(value),0.015,.985); return (1-r)*(1-r)/(2*r); }
    static Rgb Predict(double[] weights) { var v=new double[3]; for(int i=0;i<weights.Length;i++) for(int j=0;j<3;j++) v[j]+=weights[i]*Pigment[i][j]; for(int j=0;j<3;j++){var k=v[j]; v[j]=ToSrgb(1+k-Math.Sqrt(k*k+2*k));} return new(v[0],v[1],v[2]); }
    static double[] Lab(Rgb c) { double r=ToLinear(c.R),g=ToLinear(c.G),b=ToLinear(c.B); double f(double x)=>x>.008856?Math.Cbrt(x):7.787*x+16.0/116; var x=f((.4124564*r+.3575761*g+.1804375*b)/.95047);var y=f(.2126729*r+.7151522*g+.0721750*b);var z=f((.0193339*r+.1191920*g+.9503041*b)/1.08883);return [116*y-16,500*(x-y),200*(y-z)]; }
    static double Distance(double[] a,double[] b) => Math.Sqrt(a.Zip(b,(x,y)=>(x-y)*(x-y)).Sum());
    public static object Mix(Rgb target,double total) {
        var want=Lab(target); double error(double[] w)=>Distance(want,Lab(Predict(w)));
        var starts=new List<double[]> { Enumerable.Repeat(.2,5).ToArray() }; for(int i=0;i<5;i++){var w=new double[5];w[i]=1;starts.Add(w);}
        double[] best=starts[0]; double bestError=double.MaxValue;
        foreach(var start in starts){ var w=(double[])start.Clone();var e=error(w); for(double step=.25;step>.0003;step/=2){ bool changed=true; int attempts=0; while(changed && attempts++<150){changed=false; for(int i=0;i<5;i++) for(int j=0;j<5;j++) if(i!=j && w[i]>=step-1e-10){var candidate=(double[])w.Clone();candidate[i]-=step;candidate[j]+=step;var test=error(candidate);if(test<e-1e-8){e=test;w=candidate;changed=true;}}}} if(e<bestError){bestError=e;best=w;} }
        // Round to tenths of a percentage, preserving the exact 100% total.
        var units=best.Select(w=>(int)Math.Floor(w*1000)).ToArray(); var remaining=1000-units.Sum(); foreach(var i in Enumerable.Range(0,5).OrderByDescending(i=>best[i]*1000-units[i]).Take(remaining)) units[i]++;
        var rounded=units.Select(u=>u/1000.0).ToArray();var predicted=Predict(rounded); var delta=Distance(want,Lab(predicted));
        var parts=Paints.Select((p,i)=>new { name=p.Name, hex=p.Hex, percent=units[i]/10.0, amount=Math.Round(total*rounded[i],3) }).Where(p=>p.percent>0).OrderByDescending(p=>p.percent).ToArray();
        return new { hex=Hex(target), name=Name(Hex(target)), predictedHex=Hex(predicted), difference=Math.Round(delta,1), quality=delta<5?"Close simulated match":delta<15?"Approximate simulated match":"Outside the available pigment gamut", total, paints=parts, guidance=delta<15?"Mix small amounts gradually, compare a dried test swatch under neutral light, then adjust.":"These five pigments cannot reproduce this colour closely in the model. Use the recipe as a starting point or add a specialist pigment." };
    }
    public static object[] Analyse(int[] pixels,int count) {
        var points=new List<Rgb>(); for(int i=0;i<pixels.Length;i+=3)points.Add(new(pixels[i],pixels[i+1],pixels[i+2]));
        // Perceptual k-means. Choosing farthest seeds makes the palette repeatable.
        var labs=points.Select(Lab).ToArray(); var centers=new List<double[]> { new[] { labs.Average(v=>v[0]), labs.Average(v=>v[1]), labs.Average(v=>v[2]) } };
        while(centers.Count<count){ var seed=labs.Select((p,i)=>(P:p,D:centers.Min(c=>Distance(p,c)))).OrderByDescending(x=>x.D).First(); if(seed.D<1) break; centers.Add((double[])seed.P.Clone()); }
        int k=centers.Count;var membership=new int[points.Count];var totals=new int[k];var sums=new double[k][];
        for(int iteration=0;iteration<15;iteration++) { totals=new int[k];sums=Enumerable.Range(0,k).Select(_=>new double[3]).ToArray(); for(int i=0;i<points.Count;i++){ int winner=0;double dist=double.MaxValue;for(int j=0;j<k;j++){var d=Distance(labs[i],centers[j]);if(d<dist){dist=d;winner=j;}}membership[i]=winner;totals[winner]++;for(int p=0;p<3;p++)sums[winner][p]+=labs[i][p];}for(int j=0;j<k;j++)if(totals[j]>0)centers[j]=sums[j].Select(x=>x/totals[j]).ToArray(); }
        var buckets=Enumerable.Range(0,k).Select(_=>new List<Rgb>()).ToArray();for(int i=0;i<points.Count;i++)buckets[membership[i]].Add(points[i]);
        return buckets.Where(b=>b.Count>0).OrderByDescending(b=>b.Count).Select(b=>{var average=new Rgb(b.Average(x=>x.R),b.Average(x=>x.G),b.Average(x=>x.B));string hex=Hex(average);return (object)new { hex, name=Name(hex), percent=Math.Round(100.0*b.Count/points.Count,1) };}).ToArray();
    }
    public static string Name(string hex) {
        if(!TryHex(hex,out var c))return "Untitled colour";double r=c.R/255,g=c.G/255,b=c.B/255,max=Math.Max(r,Math.Max(g,b)),min=Math.Min(r,Math.Min(g,b)),d=max-min,l=(max+min)/2,s=d==0?0:d/(1-Math.Abs(2*l-1));
        if(l<.08)return "Midnight black";if(l>.96)return "Porcelain white";if(s<.09)return l<.33?"Charcoal":l<.68?"Stone grey":"Silver mist";
        double h=d==0?0:max==r?60*((g-b)/d+6)%360:max==g?60*((b-r)/d+2):60*((r-g)/d+4);
        if(h>=12&&h<50&&s<.65&&l>.38&&l<.8)return l>.64?"Warm beige":"Terracotta tan";
        string hue=h<15||h>=345?"red":h<42?"orange":h<67?"yellow":h<165?"green":h<197?"teal":h<248?"blue":h<290?"violet":"rose";
        return (l>.78?"Soft":l<.26?"Deep":s<.35?"Muted":s>.75?"Vivid":"Classic")+" "+hue;
    }
}

