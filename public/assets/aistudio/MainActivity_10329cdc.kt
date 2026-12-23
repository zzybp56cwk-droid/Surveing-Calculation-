package com.eidul.locatingsurveying

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlin.math.*

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) { super.onCreate(savedInstanceState); setContent { SurveyApp() } }
}

private fun num(s: String) = s.trim().replace(',', '.').toDoubleOrNull() ?: 0.0
private fun dms(d: String, m: String, s: String): Double = num(d) + num(m)/60.0 + num(s)/3600.0
private fun fmt(v: Double) = if (v.isFinite()) String.format(java.util.Locale.US, "%.3f", v) else "—"
private fun dmsText(v: Double): String {
    var x = ((v % 360.0) + 360.0) % 360.0
    var deg = floor(x).toInt(); val mf = (x-deg)*60; var min = floor(mf).toInt(); var sec = (mf-min)*60
    if (sec >= 59.995) { sec=0.0; min++ }; if (min>=60) { min=0; deg=(deg+1)%360 }
    return String.format(java.util.Locale.US, "%d° %02d′ %05.2f″", deg,min,sec)
}

@Composable private fun SurveyApp() {
    var page by remember { mutableIntStateOf(0) }
    val tabs = listOf("Travers", "Bearing & Distance", "Coordinate Converter", "Triangulation")
    MaterialTheme {
        Scaffold(bottomBar = { Column { Text("LCPL-(TA)-EIDUL ISLAM", modifier=Modifier.fillMaxWidth().padding(top=8.dp), textAlign=androidx.compose.ui.text.style.TextAlign.Center, style=MaterialTheme.typography.titleSmall); Text("46 DIV LOCATING", modifier=Modifier.fillMaxWidth().padding(bottom=8.dp), textAlign=androidx.compose.ui.text.style.TextAlign.Center, style=MaterialTheme.typography.labelMedium) } }) { pad ->
            Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
                Text("LOCATING SURVEYING CALCULATION", style=MaterialTheme.typography.titleLarge)
                Spacer(Modifier.height(12.dp))
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement=Arrangement.spacedBy(6.dp)) { tabs.forEachIndexed { i,t -> FilterChip(selected=page==i,onClick={page=i},label={Text(t)}) } }
                Spacer(Modifier.height(12.dp))
                when(page) { 0 -> TraversScreen(); 1 -> BearingScreen(); 2 -> ConverterScreen(); else -> TriangulationScreen() }
            }
        }
    }
}

@Composable private fun Field(label: String, value: String, onChange: (String)->Unit) {
    OutlinedTextField(value=value,onValueChange=onChange,label={Text(label)},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),modifier=Modifier.fillMaxWidth().padding(vertical=3.dp))
}
@Composable private fun ResultBox(text: String) { Text(text, style=MaterialTheme.typography.titleMedium, modifier=Modifier.fillMaxWidth().padding(vertical=10.dp)) }
@Composable private fun CopyResult(text: String) { val clip= LocalClipboardManager.current; Button(onClick={clip.setText(AnnotatedString(text))},modifier=Modifier.fillMaxWidth()) { Text("Copy Result") } }
@Composable private fun DmsFields(prefix: String, d: String, m: String, s: String, onD:(String)->Unit,onM:(String)->Unit,onS:(String)->Unit) {
    Text(prefix, style=MaterialTheme.typography.titleSmall)
    Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
        OutlinedTextField(d,onD,label={Text("Degree")},modifier=Modifier.weight(1f),singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
        OutlinedTextField(m,onM,label={Text("Minute")},modifier=Modifier.weight(1f),singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
        OutlinedTextField(s,onS,label={Text("Second")},modifier=Modifier.weight(1f),singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
    }
}

@Composable private fun TraversScreen() {
    var e by remember { mutableStateOf("12345") }; var n by remember { mutableStateOf("67890") }; var h by remember { mutableStateOf("18") }; var dist by remember { mutableStateOf("50") }
    var bd by remember { mutableStateOf("320") }; var bm by remember { mutableStateOf("20") }; var bs by remember { mutableStateOf("20") }
    var vd by remember { mutableStateOf("0") }; var vm by remember { mutableStateOf("1") }; var vs by remember { mutableStateOf("1") }; var sign by remember { mutableStateOf(true) }
    var result by remember { mutableStateOf("") }; var e2 by remember { mutableDoubleStateOf(0.0) }; var n2 by remember { mutableDoubleStateOf(0.0) }; var h2 by remember { mutableDoubleStateOf(0.0) }
    Text("Starting Coordinate",style=MaterialTheme.typography.titleMedium)
    Field("Easting (E1)",e){e=it}; Field("Northing (N1)",n){n=it}; Field("Height (H1)",h){h=it}; Field("Distance",dist){dist=it}
    DmsFields("Bearing (Clockwise from North)",bd,bm,bs,{bd=it},{bm=it},{bs=it})
    DmsFields("Vertical Angle",vd,vm,vs,{vd=it},{vm=it},{vs=it})
    Row(verticalAlignment= androidx.compose.ui.Alignment.CenterVertically) { RadioButton(sign,{sign=true}); Text("Add height"); Spacer(Modifier.width(12.dp)); RadioButton(!sign,{sign=false}); Text("Subtract height") }
    Button(onClick={ val az=Math.toRadians(dms(bd,bm,bs)); val va=Math.toRadians(dms(vd,vm,vs)); val de=num(dist)*sin(az); val dn=num(dist)*cos(az); e2=num(e)+de; n2=num(n)+dn; h2=num(h)+(if(sign) 1 else -1)*num(dist)*tan(va); result="E2 = ${fmt(e2)}\nN2 = ${fmt(n2)}\nH2 = ${fmt(h2)}" },modifier=Modifier.fillMaxWidth()) { Text("Calculate") }
    ResultBox(result); if(result.isNotBlank()) { CopyResult(result); OutlinedButton(onClick={e=fmt(e2);n=fmt(n2);h=fmt(h2)},modifier=Modifier.fillMaxWidth()){Text("পরবর্তী হিসাবের জন্য ফলাফল বসান")} }
}

@Composable private fun BearingScreen() {
    var n1 by remember { mutableStateOf("12345") }; var e1 by remember { mutableStateOf("14578") }; var n2 by remember { mutableStateOf("6578") }; var e2 by remember { mutableStateOf("65474") }; var result by remember { mutableStateOf("") }
    Text("Coordinate 1 − Coordinate 2",style=MaterialTheme.typography.titleMedium)
    Field("Northing 1",n1){n1=it}; Field("Easting 1",e1){e1=it}; Field("Northing 2",n2){n2=it}; Field("Easting 2",e2){e2=it}
    Button(onClick={ val dn=num(n1)-num(n2); val de=num(e1)-num(e2); val distance=hypot(dn,de); val bearing=(Math.toDegrees(atan2(de,dn))+360.0)%360.0; result="ΔN = ${fmt(dn)}\nΔE = ${fmt(de)}\nDistance = ${fmt(distance)}\nBearing = ${dmsText(bearing)} (${fmt(bearing)}°)" },modifier=Modifier.fillMaxWidth()){Text("Calculate")}
    ResultBox(result); if(result.isNotBlank()) CopyResult(result)
}

private fun tm(latDeg: Double, lonDeg: Double, centralMeridian: Double, falseNorthing: Double): Pair<Double,Double> {
    val a=6378137.0; val f=1/298.257223563; val k0=0.9996; val e2=f*(2-f); val ep2=e2/(1-e2)
    val lat=Math.toRadians(latDeg); val lon=Math.toRadians(lonDeg); val lon0=Math.toRadians(centralMeridian)
    val n= a/sqrt(1-e2*sin(lat).pow(2)); val t=tan(lat).pow(2); val c=ep2*cos(lat).pow(2); val aa=cos(lat)*(lon-lon0)
    val m=a*((1-e2/4-3*e2.pow(2)/64-5*e2.pow(3)/256)*lat-(3*e2/8+3*e2.pow(2)/32+45*e2.pow(3)/1024)*sin(2*lat)+(15*e2.pow(2)/256+45*e2.pow(3)/1024)*sin(4*lat)-(35*e2.pow(3)/3072)*sin(6*lat))
    val east=500000+k0*n*(aa+(1-t+c)*aa.pow(3)/6+(5-18*t+t*t+72*c-58*ep2)*aa.pow(5)/120)
    val north=falseNorthing+k0*(m+n*tan(lat)*(aa.pow(2)/2+(5-t+9*c+4*c*c)*aa.pow(4)/24+(61-58*t+t*t+600*c-330*ep2)*aa.pow(6)/720))
    return east to north
}
@Composable private fun ConverterScreen() {
    var lat by remember { mutableStateOf("23.8103") }; var lon by remember { mutableStateOf("90.4125") }; var system by remember { mutableStateOf("WGS 84 / UTM Zone 46N") }; var result by remember { mutableStateOf("") }
    Text("Latitude / Longitude to Easting / Northing")
    Field("Latitude (Decimal Degree)",lat){lat=it}; Field("Longitude (Decimal Degree)",lon){lon=it}
    listOf("BUTM (WGS84)","WGS 84 / UTM Zone 46N","WGS 84 / UTM Zone 45N").forEach { Row(verticalAlignment= androidx.compose.ui.Alignment.CenterVertically) { RadioButton(system==it,{system=it}); Text(it) } }
    Button(onClick={ val la=num(lat); val lo=num(lon); if(la !in -80.0..84.0 || lo !in -180.0..180.0) result="Invalid Latitude / Longitude" else { val zone=if(system.contains("46N")) 93.0 else if(system.contains("45N")) 87.0 else 90.0; val fn=if(system.startsWith("BUTM")) 0.0 else 0.0; val p=tm(la,lo,zone,fn); result="Easting = ${fmt(p.first)} m\nNorthing = ${fmt(p.second)} m\nSystem = $system" } },modifier=Modifier.fillMaxWidth()){Text("Convert")}
    ResultBox(result); if(result.isNotBlank()) CopyResult(result)
    Text("Note: BUTM (WGS84) এখানে Central Meridian 90°, Scale 0.9996, False Easting 500000 m ও False Northing 0 m ব্যবহার করে। এটি Everest datum-ভিত্তিক পুরোনো BTM নয়।",style=MaterialTheme.typography.bodySmall)
}

@Composable private fun TriangulationScreen() {
    var side by remember { mutableStateOf("100") }; var ad by remember { mutableStateOf("20") }; var am by remember { mutableStateOf("20") }; var ass by remember { mutableStateOf("20") }; var bd by remember { mutableStateOf("40") }; var bm by remember { mutableStateOf("20") }; var bs by remember { mutableStateOf("20") }; var result by remember { mutableStateOf("") }
    Field("Known Side",side){side=it}; DmsFields("Angle A",ad,am,ass,{ad=it},{am=it},{ass=it}); DmsFields("Angle B",bd,bm,bs,{bd=it},{bm=it},{bs=it})
    Button(onClick={ val a=dms(ad,am,ass); val b=dms(bd,bm,bs); if(a<=0 || a>=180 || b<=0 || b>=180 || sin(Math.toRadians(a))==0.0) result="Angle must be between 0° and 180°" else { val x=num(side)*sin(Math.toRadians(b))/sin(Math.toRadians(a)); result="Required Side = ${fmt(x)}" } },modifier=Modifier.fillMaxWidth()){Text("Calculate")}
    ResultBox(result); if(result.isNotBlank()) CopyResult(result)
    Text("Formula: Required Side = Known Side ÷ sin(A) × sin(B)",style=MaterialTheme.typography.bodySmall)
}
